// Relais de secours, quand deux téléphones ne peuvent pas se parler directement.
//
// En 4G/5G, les opérateurs bloquent souvent le lien direct (WebRTC). Les messages
// passent alors par un serveur MQTT public et gratuit, sans compte. Ils sont chiffrés
// avec une clé tirée du code de la salle : ça évite de les laisser en clair sur un
// serveur public, mais un code de 4 lettres ne protège pas un vrai secret.

const env = import.meta.env || {};
export const RELAY_URLS = env.VITE_RELAY_URLS
  ? env.VITE_RELAY_URLS.split(',')
  : ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt'];

const PING_MS = 4000;
const LOST_MS = 16000;
const HELLO_MS = 1500;
const SLICE = 40000;

const enc = new TextEncoder();
const dec = new TextDecoder();
const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('');

// Chiffrement et nom de canal, propres à une salle.
export async function roomSecrets(room) {
  const digest = async (text) => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(text)));
  const key = await crypto.subtle.importKey('raw', await digest(`cle:${room}`), 'AES-GCM', false, ['encrypt', 'decrypt']);
  const topic = Array.from((await digest(`canal:${room}`)).slice(0, 12), (b) => b.toString(16).padStart(2, '0')).join('');
  return {
    topic: `soiree-jeux/${topic}`,
    async seal(value) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const body = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(value))));
      const out = new Uint8Array(12 + body.length);
      out.set(iv);
      out.set(body, 12);
      return out;
    },
    // Renvoie null si le message ne vient pas de cette salle.
    async unseal(bytes) {
      try {
        const data = new Uint8Array(bytes);
        const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.slice(0, 12) }, key, data.slice(12));
        return JSON.parse(dec.decode(plain));
      } catch {
        return null;
      }
    },
  };
}

// Découpe les gros messages, et les recolle en écartant doublons et morceaux perdus.
export function slices(kind, data, size = SLICE) {
  const text = data === undefined ? '' : JSON.stringify(data);
  const n = Math.max(1, Math.ceil(text.length / size));
  return Array.from({ length: n }, (_, i) => ({ kind, i, n, part: text.slice(i * size, (i + 1) * size) }));
}

export function createReceiver() {
  let last = 0;
  let parts = [];
  // Renvoie { kind, data } quand un message est complet, sinon null.
  return (frame) => {
    if (!(frame.seq > last)) return null; // déjà reçu
    if (frame.seq !== last + 1) parts = [];
    last = frame.seq;
    if (frame.i !== parts.length) {
      parts = [];
      return null;
    }
    parts.push(frame.part);
    if (parts.length < frame.n) return null;
    const text = parts.join('');
    parts = [];
    return { kind: frame.kind, data: text ? JSON.parse(text) : undefined };
  };
}

async function openMqtt(url) {
  const { default: mqtt } = await import('mqtt');
  return mqtt.connect(url, { clientId: `sj-${randomId()}`, clean: true, reconnectPeriod: 2000, connectTimeout: 6000, keepalive: 30 });
}

// Envoi dans l'ordre : le chiffrement est asynchrone, on enchaîne.
function createSender(client, secrets, topic, from) {
  let seq = 0;
  let chain = Promise.resolve();
  return (kind, data) => {
    for (const s of slices(kind, data)) {
      const frame = { ...s, from, seq: ++seq };
      chain = chain.then(async () => {
        const bytes = await secrets.seal(frame);
        if (!client.disconnecting) client.publish(topic, bytes, { qos: 1 });
      });
    }
  };
}

function onFrames(client, secrets, handle) {
  let chain = Promise.resolve();
  client.on('message', (_topic, bytes) => {
    chain = chain.then(async () => {
      const frame = await secrets.unseal(bytes);
      if (frame && typeof frame.from === 'string') handle(frame);
    });
    chain = chain.catch((e) => console.warn('relais', e));
  });
}

// Côté hôte : écoute sur tous les relais. Un lien s'utilise comme une connexion directe (open, send, close).
export function relayHost(room, { onData, onClose }) {
  let stopped = false;
  const clients = [];
  const links = new Map(); // identifiant du téléphone -> lien

  const drop = (id) => {
    const link = links.get(id);
    if (!link) return;
    links.delete(id);
    link.open = false;
    onClose(link);
  };

  const listen = async (url) => {
    const secrets = await roomSecrets(room);
    const client = await openMqtt(url);
    if (stopped) return client.end(true);
    clients.push(client);
    client.on('error', (e) => console.warn('relais', url, e.message));
    client.on('connect', () => client.subscribe(`${secrets.topic}/hote`, { qos: 1 }));
    onFrames(client, secrets, (frame) => {
      let link = links.get(frame.from);
      if (!link) {
        // Lien inconnu (l'hôte a rechargé, ou l'a cru perdu) : le téléphone doit se représenter.
        if (frame.kind !== 'syn') return;
        const send = createSender(client, secrets, `${secrets.topic}/${frame.from}`, 'hote');
        link = {
          open: true,
          receive: createReceiver(),
          raw: send,
          send: (msg) => link.open && send('data', msg),
          close: () => drop(frame.from),
        };
        links.set(frame.from, link);
      }
      link.seen = Date.now();
      const msg = link.receive(frame);
      if (msg?.kind === 'syn') link.raw('ack');
      else if (msg?.kind === 'ping') link.raw('pong');
      else if (msg?.kind === 'bye') drop(frame.from);
      else if (msg?.kind === 'data') onData(link, msg.data);
    });
  };
  for (const url of RELAY_URLS) listen(url).catch((e) => console.warn('relais', url, e));

  const watch = setInterval(() => {
    for (const [id, link] of links) if (Date.now() - link.seen > LOST_MS) drop(id);
  }, PING_MS);

  return {
    destroy() {
      stopped = true;
      clearInterval(watch);
      for (const link of links.values()) link.open = false;
      for (const c of clients) c.end(true);
    },
  };
}

// Côté joueur : essaie un relais. onOpen quand l'hôte a répondu, onClose si le lien est perdu.
export function relayJoin(room, url, { onOpen, onData, onClose }) {
  const id = randomId();
  let client;
  let send = () => {};
  let seen = Date.now();
  let closed = false;
  let hello;
  const link = {
    open: false,
    send: (msg) => link.open && send('data', msg),
    close: () => finish(false),
  };

  const timer = setInterval(() => {
    if (link.open) {
      if (Date.now() - seen > LOST_MS) finish(true);
      else send('ping');
    }
  }, PING_MS);

  function finish(notify) {
    if (closed) return;
    closed = true;
    clearInterval(timer);
    clearInterval(hello);
    if (link.open) send('bye');
    link.open = false;
    // Laisse partir le « bye » avant de couper.
    setTimeout(() => client?.end(true), 300);
    if (notify) onClose();
  }

  (async () => {
    const secrets = await roomSecrets(room);
    client = await openMqtt(url);
    if (closed) return client.end(true);
    const receive = createReceiver();
    send = createSender(client, secrets, `${secrets.topic}/hote`, id);
    client.on('error', (e) => console.warn('relais', url, e.message));
    client.on('connect', () =>
      client.subscribe(`${secrets.topic}/${id}`, { qos: 1 }, () => {
        if (closed || link.open || hello) return;
        send('syn');
        hello = setInterval(() => send('syn'), HELLO_MS);
      }),
    );
    onFrames(client, secrets, (frame) => {
      if (closed) return;
      seen = Date.now();
      const msg = receive(frame);
      if (msg?.kind === 'ack' && !link.open) {
        clearInterval(hello);
        link.open = true;
        onOpen(link);
      } else if (msg?.kind === 'data') onData(msg.data);
    });
  })().catch((e) => {
    console.warn('relais', url, e);
    finish(true);
  });

  return link;
}

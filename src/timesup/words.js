// Paquet de cartes de base, écrit pour ce jeu (ce n'est pas la liste officielle
// du jeu du commerce). Une carte par élément, séparés par « | ».

const pack = (s) => s.split('|').map((w) => w.trim()).filter(Boolean);

export const THEMES = {
  celebrites: {
    label: '⭐ Célébrités',
    words: pack(`Johnny Hallyday|Zinédine Zidane|Kylian Mbappé|Omar Sy|Jean Dujardin|Louis de Funès|Céline Dion|Aya Nakamura|Stromae|Édith Piaf
|Charles Aznavour|Jean-Jacques Goldman|Mylène Farmer|Daft Punk|David Guetta|Jul|Orelsan|Angèle|Florence Foresti|Gad Elmaleh
|Jamel Debbouze|Coluche|Gérard Depardieu|Catherine Deneuve|Brigitte Bardot|Marion Cotillard|Sophie Marceau|Jean Reno|Alain Delon|Jean-Paul Belmondo
|Cyril Hanouna|Nagui|Jean-Pierre Foucault|Denis Brogniart|Stéphane Plaza|Philippe Etchebest|Cyril Lignac|Nabilla|Squeezie|Cyprien
|Michael Jackson|Madonna|Beyoncé|Rihanna|Lady Gaga|Taylor Swift|Eminem|Elvis Presley|Freddie Mercury|Bob Marley
|Elton John|Shakira|Justin Bieber|Ed Sheeran|Britney Spears|Snoop Dogg|Kanye West|Adele|Dua Lipa|Billie Eilish
|Leonardo DiCaprio|Brad Pitt|Angelina Jolie|Tom Cruise|Johnny Depp|Will Smith|Arnold Schwarzenegger|Sylvester Stallone|Bruce Willis|Chuck Norris
|Marilyn Monroe|Charlie Chaplin|Morgan Freeman|Scarlett Johansson|Emma Watson|George Clooney|Jackie Chan|Bruce Lee|Mister Bean|Dwayne Johnson
|Kim Kardashian|Paris Hilton|Elon Musk|Bill Gates|Steve Jobs|Mark Zuckerberg|Jeff Bezos|Gordon Ramsay|Oprah Winfrey|David Beckham
|Cristiano Ronaldo|Lionel Messi|Neymar|Pelé|Diego Maradona|Usain Bolt|Rafael Nadal|Roger Federer|Serena Williams|Mike Tyson
|Mohamed Ali|Michael Jordan|LeBron James|Tony Parker|Teddy Riner|Antoine Dupont|Léon Marchand|Thierry Henry|Didier Deschamps|Michael Schumacher
|Alfred Hitchcock|Steven Spielberg|Stephen King|J. K. Rowling|Thomas Pesquet|Karl Lagerfeld`),
  },
  histoire: {
    label: '🏛️ Histoire et culture',
    words: pack(`Napoléon Bonaparte|Jeanne d'Arc|Louis XIV|Marie-Antoinette|Charlemagne|Vercingétorix|Jules César|Cléopâtre|Toutankhamon|Alexandre le Grand
|Gengis Khan|Christophe Colomb|Neil Armstrong|Charles de Gaulle|Jacques Chirac|François Mitterrand|Simone Veil|Emmanuel Macron|Nicolas Sarkozy|François Hollande
|Donald Trump|Barack Obama|John F. Kennedy|Abraham Lincoln|Winston Churchill|La reine Élisabeth II|Lady Diana|Vladimir Poutine|Angela Merkel|Nelson Mandela
|Gandhi|Martin Luther King|Che Guevara|Le pape François|Mère Teresa|Le Dalaï-lama|Bouddha|Jésus|Moïse|Adam et Ève
|Albert Einstein|Isaac Newton|Marie Curie|Louis Pasteur|Galilée|Charles Darwin|Thomas Edison|Gustave Eiffel|Sigmund Freud|Socrate
|Léonard de Vinci|La Joconde|Pablo Picasso|Vincent van Gogh|Claude Monet|Salvador Dalí|Frida Kahlo|Michel-Ange|Mozart|Beethoven
|Victor Hugo|Molière|Voltaire|Jules Verne|Émile Zola|Jean de La Fontaine|Antoine de Saint-Exupéry|William Shakespeare|Agatha Christie|Anne Frank
|Zeus|Hercule|Le cheval de Troie|Méduse|Ulysse|Cupidon|Le Minotaure|Al Capone|Jack l'Éventreur|Barbe Noire
|La Révolution française|La prise de la Bastille|Le Titanic|La chute du mur de Berlin|Mai 68|Le Moyen Âge|Les Vikings|La guillotine|Le premier pas sur la Lune|La peste noire`),
  },
  fiction: {
    label: '🦸 Personnages de fiction',
    words: pack(`Harry Potter|Hermione Granger|Voldemort|Dumbledore|Dark Vador|Maître Yoda|Chewbacca|Luke Skywalker|R2-D2|Gandalf
|Frodon|Gollum|Astérix|Obélix|Idéfix|Tintin|Le capitaine Haddock|Lucky Luke|Les Dalton|Gaston Lagaffe
|Titeuf|Boule et Bill|Le Schtroumpf farceur|Gargamel|Le Marsupilami|Superman|Batman|Le Joker|Spider-Man|Wonder Woman
|Hulk|Iron Man|Thor|Captain America|Deadpool|Wolverine|Mickey Mouse|Donald Duck|Dingo|Picsou
|Cendrillon|Blanche-Neige|La Belle au bois dormant|La Petite Sirène|Aladdin|Simba|Mufasa|Elsa|Olaf|Vaiana
|Buzz l'Éclair|Woody|Nemo|Dory|Shrek|L'Âne de Shrek|Le Chat potté|Les Minions|Ratatouille|Wall-E
|Pinocchio|Peter Pan|Le capitaine Crochet|La fée Clochette|Bambi|Dumbo|Mowgli|Baloo|Tarzan|Winnie l'ourson
|Le Petit Chaperon rouge|Le Petit Prince|Alice au pays des merveilles|Le Père Noël|La petite souris|Robin des Bois|Zorro|D'Artagnan|Arsène Lupin|Sherlock Holmes
|James Bond|Indiana Jones|Rocky Balboa|Rambo|Terminator|E.T. l'extra-terrestre|King Kong|Godzilla|Dracula|Frankenstein
|Jack Sparrow|Forrest Gump|Hannibal Lecter|Mary Poppins|Willy Wonka|Homer Simpson|Bart Simpson|Bob l'éponge|Scooby-Doo|Tom et Jerry
|Bugs Bunny|Titi et Grosminet|La Panthère rose|Garfield|Snoopy|Dora l'exploratrice|Peppa Pig|Barbie|Super Mario|Luigi
|Princesse Peach|Bowser|Pikachu|Sonic|Pac-Man|Lara Croft|Link de Zelda|Son Goku|Vegeta|Naruto
|Luffy|Walter White|Sheldon Cooper|Jon Snow|Daenerys Targaryen|OSS 117|Perceval de Kaamelott|Quasimodo|Joséphine ange gardien|Mercredi Addams`),
  },
  films: {
    label: '🎬 Films, séries, télé',
    words: pack(`Intouchables|Bienvenue chez les Ch'tis|La Grande Vadrouille|Le Dîner de cons|Les Visiteurs|Le Père Noël est une ordure|Les Bronzés font du ski|Camping|Taxi|Le Fabuleux Destin d'Amélie Poulain
|Astérix et Obélix : Mission Cléopâtre|La Cité de la peur|Qu'est-ce qu'on a fait au Bon Dieu ?|Les Choristes|La Haine|Le Gendarme de Saint-Tropez|Les Tuche|Titanic|Avatar|Matrix
|Inception|Star Wars|Jurassic Park|Les Dents de la mer|Retour vers le futur|Le Parrain|Pulp Fiction|Gladiator|Fight Club|Le Seigneur des anneaux
|Pirates des Caraïbes|Fast and Furious|Mission impossible|Maman, j'ai raté l'avion|Dirty Dancing|Grease|Pretty Woman|Love Actually|Twilight|Hunger Games
|Very Bad Trip|Saw|L'Exorciste|Shining|Le Roi lion|La Reine des neiges|Toy Story|Cars|Là-haut|Vice-versa
|Friends|Game of Thrones|Breaking Bad|Stranger Things|La Casa de papel|Squid Game|Prison Break|Grey's Anatomy|Dr House|Desperate Housewives
|The Walking Dead|Peaky Blinders|Lost|Les Simpson|South Park|How I Met Your Mother|Kaamelott|Un gars, une fille|Plus belle la vie|Caméra Café
|H|Koh-Lanta|Fort Boyard|Questions pour un champion|Le Juste Prix|La Roue de la fortune|N'oubliez pas les paroles|Danse avec les stars|The Voice|Star Academy
|Top Chef|Le Meilleur Pâtissier|L'amour est dans le pré|Pékin Express|Les Anges de la télé-réalité|Secret Story|Qui veut gagner des millions ?|Motus|Des chiffres et des lettres|Les Guignols de l'info
|L'Eurovision|Le journal de 20 heures|La météo|Les Marseillais|C'est pas sorcier|Le Tour de France`),
  },
  lieux: {
    label: '🌍 Lieux',
    words: pack(`La tour Eiffel|L'Arc de triomphe|Le Louvre|Les Champs-Élysées|Notre-Dame de Paris|Le Sacré-Cœur|Le Moulin Rouge|Le château de Versailles|Le Mont-Saint-Michel|Le mont Blanc
|La dune du Pilat|Le Stade de France|Disneyland Paris|Le Parc Astérix|Le Puy du Fou|Marseille|La Bretagne|La Corse|Saint-Tropez|Lourdes
|La statue de la Liberté|Times Square|La Maison-Blanche|Le Grand Canyon|Hollywood|Las Vegas|Les chutes du Niagara|Le triangle des Bermudes|Le Machu Picchu|Le Christ Rédempteur de Rio
|La forêt amazonienne|Les pyramides d'Égypte|Le Sphinx|Le Sahara|La Grande Muraille de Chine|Le Taj Mahal|L'Everest|Le mont Fuji|Tokyo|L'opéra de Sydney
|Big Ben|Buckingham Palace|Stonehenge|Le Loch Ness|Le Colisée|La tour de Pise|Venise|Pompéi|Le Vatican|La Sagrada Família
|Ibiza|Amsterdam|Le pôle Nord|Tchernobyl|L'île de Pâques|L'Atlantide|La Lune|Mars|La Voie lactée|IKEA
|La piscine municipale|La boîte de nuit|La salle d'attente|La fête foraine|Le zoo|La station-service|Le camping|La maison hantée|La déchetterie|La plage
|Le casino|La prison|Le cimetière|L'aéroport|Le métro|La bibliothèque|La salle de sport|Le grenier|L'igloo|Le phare`),
  },
  objets: {
    label: '🧰 Objets et nourriture',
    words: pack(`Un parapluie|Une brosse à dents|Un aspirateur|Une trottinette électrique|Un grille-pain|Un sèche-cheveux|Une télécommande|Une tronçonneuse|Un tire-bouchon|Une machine à laver
|Un fer à repasser|Une montgolfière|Un ascenseur|Une boussole|Un réveil|Un ventilateur|Une perceuse|Un trampoline|Une couette|Un rouleau de papier toilette
|Une ventouse à toilettes|Un peigne à poux|Un appareil dentaire|Des béquilles|Un fauteuil roulant|Des menottes|Un lance-flammes|Une catapulte|Un boomerang|Un yo-yo
|Un cerf-volant|Une boule à facettes|Une cornemuse|Un accordéon|Une batterie|Un triangle|Un didgeridoo|Un détecteur de fumée|Un nain de jardin|Une boule de cristal
|Un déambulateur|Un sous-marin|Un hélicoptère|Un tracteur|Un corbillard|Un camion poubelle|Une fusée|Un pédalo|Une tente Quechua|Un barbecue
|Un string|Des chaussettes trouées|Des tongs|Un kilt|Une cravate|Une perruque|Un gilet jaune|Un bonnet de bain|Des talons aiguilles|Une combinaison de ski
|Une raclette|Une fondue|Un kebab|Un croissant|Une baguette|Un croque-monsieur|Un cassoulet|Une choucroute|Des escargots|Des cuisses de grenouille
|Une crêpe|Une galette des rois|Une bûche de Noël|Un éclair au chocolat|Un macaron|De la barbe à papa|Un chewing-gum|Du Nutella|Des sushis|Une pizza ananas
|Des spaghettis bolognaise|Un œuf à la coque|Un artichaut|Un ananas|Une noix de coco|Un oignon|Un piment|Du camembert|Du foie gras|Du popcorn
|Un pastis|Un mojito|Du champagne|Une bière pression|Un shot de tequila|Un Big Mac|Une soupe à l'oignon|Une andouillette|Un smoothie|Un ticket de métro`),
  },
  animaux: {
    label: '🦒 Animaux',
    words: pack(`Un kangourou|Une girafe|Un pingouin|Un paresseux|Un flamant rose|Une pieuvre|Un hérisson|Une chauve-souris|Un requin-marteau|Un caméléon
|Un raton laveur|Un gorille|Un crocodile|Un éléphant|Un rhinocéros|Un hippopotame|Une autruche|Un dromadaire|Un koala|Un panda
|Un ornithorynque|Un paon|Un toucan|Un perroquet|Un pigeon|Une mouette|Un coq|Une dinde|Un vautour|Un hibou
|Un moustique|Une mouche|Une mante religieuse|Une coccinelle|Un mille-pattes|Une mygale|Un scorpion|Un escargot|Une limace|Un ver de terre
|Une méduse|Un homard|Un hippocampe|Une étoile de mer|Un dauphin|Une baleine|Un poisson rouge|Un poisson-globe|Une tortue|Un anaconda
|Un caniche|Un teckel|Un chihuahua|Un chat persan|Un hamster|Un cochon d'Inde|Un lama|Un âne|Un sanglier|Un putois
|Une taupe|Un castor|Un écureuil|Un renard|Un loup|Une hyène|Un ours polaire|Un T-Rex|Une licorne|Un dragon`),
  },
  situations: {
    label: '😂 Actions et situations',
    words: pack(`Rater son bus|Une panne de réveil|Une gueule de bois|Un entretien d'embauche|Un premier rendez-vous|Un mariage|Un divorce|Un accouchement|Une lune de miel|Un enterrement de vie de garçon
|Une réunion Zoom|Le télétravail|Une déclaration d'impôts|Un contrôle technique|Un embouteillage|Un déménagement|Monter un meuble en kit|Une fuite d'eau|Un repas de famille|Les soldes
|Un karaoké|Un saut en parachute|Un saut à l'élastique|Un marathon|Un créneau|Le permis de conduire|Un contrôle de police|Un excès de vitesse|Un tatouage|Une épilation à la cire
|Un coup de soleil|Un mal de mer|Un torticolis|Une crampe|Une extinction de voix|Avoir le hoquet|Éternuer|Ronfler|Un somnambule|Un fou rire
|Glisser sur une peau de banane|Marcher sur un Lego|Se cogner le petit orteil|Une crotte de chien|Se coincer les cheveux|Oublier ses clés|Une batterie à 1 %|Un mot de passe oublié|Un selfie|Une photo de classe
|Une bataille de boules de neige|Un bonhomme de neige|Un cache-cache|Une bataille de polochons|Un château de sable|Une chasse aux œufs|Un poisson d'avril|Un tour de magie|Un strip-tease|Un slow
|La chenille|La Macarena|Le moonwalk|Un headbang|Un haka|La danse des canards|Un penalty|Un tir au but raté|Un smash|Un plaquage
|Le curling|Le saut à la perche|La natation synchronisée|Le ski nautique|L'escrime|Le sumo|La pétanque|Le yoga|Un salto arrière|Une planche de gainage
|Un dentiste|Un plombier|Un clown|Un ventriloque|Un mime|Un chef d'orchestre|Un bûcheron|Un fakir|Un paparazzi|Un pickpocket
|Un cambrioleur|Un ninja|Un cosmonaute|Un maître-nageur|Un contrôleur SNCF|Une grève|Une vieille tante qui pique|Un stagiaire|Un vegan|Un hypocondriaque
|Un braquage|Une coupure de courant|Un tremblement de terre|Un feu d'artifice|Le Nouvel An|La Saint-Valentin|Halloween|La Fête de la musique|Le 14 Juillet|Le confinement`),
  },
};

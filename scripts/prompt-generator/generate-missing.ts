import fs from 'node:fs/promises';
import path from 'node:path';
import { generatePrompt, getAnimationConfig } from './generator.ts';
import { parseSpriteSize } from './size.ts';
import type { AnimationType } from './types.ts';

type EntityCategory = 'player' | 'npc' | 'monster' | 'boss';

interface CharacterPromptSpec {
  readonly folder: string;
  readonly name: string;
  readonly category: EntityCategory;
  readonly roleSummary: string;
  readonly biome: string;
  readonly size?: string;
  readonly requiredAnimations: readonly AnimationType[];
  readonly descriptions: Partial<Record<AnimationType, string>>;
}

const PLAYER_ANIMATIONS: readonly AnimationType[] = [
  'idle',
  'walk',
  'run',
  'attack',
  'skill',
  'defend',
  'hurt',
  'death',
];

const NPC_ANIMATIONS: readonly AnimationType[] = ['idle'];

const MONSTER_ANIMATIONS: readonly AnimationType[] = [
  'idle',
  'walk',
  'attack',
  'hurt',
  'death',
];

const CASTER_OR_BOSS_ANIMATIONS: readonly AnimationType[] = [
  'idle',
  'walk',
  'attack',
  'skill',
  'hurt',
  'death',
];

/**
 * Complete registry of all 24 characters in our HD-2D MMORPG:
 * - 6 Player Jobs (matching `JOB_SPRITE_FOLDERS` in `src/assets/PixelArtGenerator.ts`)
 * - 3 Town NPCs (matching `createSanctuaryNPCs` in `src/entities/NPC.ts`)
 * - 15 Hunting Zone Monsters & Bosses (matching `MONSTER_ARCHETYPES` in `src/systems/EnemyRegistry.ts`)
 */
export const GAME_CHARACTER_CATALOG: readonly CharacterPromptSpec[] = [
  // ============================================================================
  // 1. PLAYABLE HERO JOBS (6)
  // ============================================================================
  {
    folder: 'warrior',
    name: 'Vaelen (Warrior)',
    category: 'player',
    roleSummary: 'Vanguard Knight · Sword & Shield',
    biome: 'Playable Hero Class',
    requiredAnimations: PLAYER_ANIMATIONS,
    descriptions: {
      idle: 'Ksatria muda gagah berzirah pelat perak berkilau dengan aksen biru kerajaan dan lis emas, jubah merah tua mengalir di bahu, memegang pedang baja panjang di tangan kanan dan perisai singa berbingkai emas di tangan kiri, gaya JRPG klasik',
      walk: 'langkah tegap mantap berzirah besi dengan jubah merah terayun halus dan perisai terjaga di sisi tubuh',
      run: 'berlari maju gagah condong ke depan dengan jubah merah berkibar kencang, pedang ditarik ke samping dan perisai siap menerjang',
      attack: 'Tebasan pedang baja panjang yang tegas dengan efek kilatan cahaya biru putih berbentuk busur tajam (pixel smear arc)',
      skill: 'Whirlwind Slash & Blade Storm: mengangkat pedang bercahaya emas terang lalu melepaskan tebasan energi emas melingkar berdaya hancur tinggi dengan percikan cahaya keemasan',
      defend: 'mengangkat perisai singa berbingkai emas ke depan tubuh dengan kuda-kuda rendah kokoh untuk menangkis hantaman musuh',
      hurt: 'tersentak mundur singkat sambil menahan benturan dengan perisai dan zirah perak tetap kokoh',
      death: 'lutut goyah lalu tumbang dramatis ke tanah dengan pedang dan perisai terlepas di samping tubuh serta jubah merah terhampar',
    },
  },
  {
    folder: 'mage',
    name: 'Lyra (Mage)',
    category: 'player',
    roleSummary: 'Elemental Arcanist · Astral Staff',
    biome: 'Playable Hero Class',
    requiredAnimations: PLAYER_ANIMATIONS,
    descriptions: {
      idle: 'Penyihir wanita anime JRPG mengenakan jubah biru indigo tua dan ungu dengan bordir bintang emas, topi penyihir runcing berlis emas, rambut perak panjang, memegang tongkat sihir kristal biru bercahaya aura arcanum',
      walk: 'langkah anggun ringan dengan ujung jubah penyihir dan rambut perak bergerak lembut sambil memegang tongkat kristal',
      run: 'berlari lincah condong ke depan dengan jubah biru indigo berkibar lebar, topi terjaga, dan tongkat sihir dipegang miring',
      attack: 'Mengayunkan tongkat kristal untuk menembakkan proyektil sinar sihir biru cyan bercahaya dengan percikan bintang arcane',
      skill: 'Fireball & Frost Nova: mengangkat tongkat sihir tinggi menyalurkan pusaran api oranye dan kristal es biru menyala di sekeliling tubuh sebelum melepaskan ledakan sihir dahsyat',
      defend: 'mengangkat tongkat di depan dada sambil memunculkan perisai sihir transparan biru cyan berkilau rune untuk menahan serangan',
      hurt: 'tubuh terdorong mundur dengan topi sedikit miring dan jubah tersibak saat menerima serangan',
      death: 'kehilangan tenaga sihir, jatuh berlutut lalu rebah miring ke tanah dengan tongkat kristal tergeletak di sisi tubuh',
    },
  },
  {
    folder: 'archer',
    name: 'Rowan (Archer — Gale-Clockwork Falconer)',
    category: 'player',
    roleSummary: 'Gale-Clockwork Falconer · Brass Ether-Gear Recurve Bow & Clockwork Falcon',
    biome: 'Playable Hero Class',
    requiredAnimations: PLAYER_ANIMATIONS,
    descriptions: {
      idle: 'Pemanah ikonik Gale-Clockwork Falconer bergaya 32-bit JRPG (TANPA tudung hijau): rambut pirang sampanye acak-acakan dengan kacamata penerbang kuningan antik berlensa pirus pucat bertengger di dahi, jubah bahu asimetris biru dongker-indigo berlis emas antik di atas tunik gading hangat dengan tali dada kulit gelap bersilang, sarung tangan dan sepatu bot kulit cokelat tua, tabung panah pinggul berlis merah marun berisi panah berbulu pucat, memegang busur lengkung mekanis kuningan-gading dengan roda gigi ether pirus pucat bercahaya di dekat pegangan, serta elang mekanis kuningan-cokelat mungil bertengger rapi di lengan kiri/bahu',
      walk: 'langkah ringan lincah ala pemburu clockwork dengan jubah biru dongker asimetris terayun halus, busur mekanis kuningan-gading beroda gigi pirus dipegang rendah siap bidik, dan elang mekanis mungil bertengger erat di bahu/lengan dalam batas sel',
      run: 'berlari cepat gesit condong ke depan, jubah bahu biru dongker berlis emas berkibar dinamis, busur mekanis ditarik sejajar sisi tubuh, dan elang mekanis mungil mengepak rapat di dekat bahu dalam batas sel',
      attack: 'Menarik tali busur mekanis kuningan-gading dengan roda gigi ether pirus berpendar terang dan melepaskan anak panah cepat berjejak cahaya pirus pucat dan rune roda gigi emas antik (tanpa mengecilkan tubuh karakter)',
      skill: 'Clockwork Gale & Falcon Piercing Shot: memutar roda gigi ether pirus pada busur mekanis hingga memancarkan pusaran angin clockwork emas-pirus kompak dan melesatkan tembakan panah penembus bercahaya emas-pirus bersama sambaran elang mekanis mungil di dalam batas sel',
      defend: 'kuda-kuda rendah sigap menyilangkan busur mekanis kuningan-gading di depan dada dengan kilau perisai roda gigi pirus pucat sementara elang mekanis merapat di bahu',
      hurt: 'tersentak mundur singkat dengan bahu terangkat saat terkena serangan sambil tetap menggenggam busur mekanis dan elang mekanis mungil ikut mengepak kaget rapat di dekat bahu',
      death: 'terhuyung mundur lalu jatuh tumbang miring/tengkurap ke tanah dengan jubah biru dongker terhampar, busur mekanis kuningan-gading terlepas di samping tangan, dan elang mekanis mungil melayang/hinggap rendah di samping tubuh di dalam batas sel',
    },
  },
  {
    folder: 'pendekar',
    name: 'Pendekar (Silat)',
    category: 'player',
    roleSummary: 'Nusantara Martial Artist · Pencak Silat',
    biome: 'Playable Hero Class',
    requiredAnimations: PLAYER_ANIMATIONS,
    descriptions: {
      idle: 'Pendekar Pencak Silat Nusantara gagah bergaya anime JRPG, mengenakan baju pangsi hitam berlis emas dan kain samping batik cokelat keemasan, ikat kepala udeng merah marun, sabuk kain oranye menyala, berdiri dalam kuda-kuda silat elegan tangan kosong berbalut perban bela diri',
      walk: 'langkah ringan penuh kendali ala pesilat dengan kain batik dan ujung ikat kepala bergerak luwes',
      run: 'berlari cepat rendah dan gesit dengan posisi tangan siap serang serta selendang pinggang berkibar dinamis',
      attack: 'Serangan pukulan telapak dan cakar harimau cepat beruntun dengan jejak aura angin oranye keemasan yang tajam',
      skill: 'Pukulan Tenaga Dalam: menghimpun energi chi emas-cyan di kedua telapak tangan lalu mendorongkan hantaman tenaga dalam dahsyat dengan cincin gelombang kejut bercahaya',
      defend: 'pasang kuda-kuda silat kokoh merendah dengan kedua lengan menyilang di depan dada menangkis serangan lawan',
      hurt: 'tubuh terhentak mundur singkat sambil cepat menstabilkan kuda-kuda silat',
      death: 'kuda-kuda runtuh, jatuh berlutut lalu roboh rebah ke tanah dengan ikat kepala dan kain samping terhampar',
    },
  },
  {
    folder: 'cleric',
    name: 'Cleric (Support)',
    category: 'player',
    roleSummary: 'Radiant Priest · Holy Staff & Light',
    biome: 'Playable Hero Class',
    requiredAnimations: PLAYER_ANIMATIONS,
    descriptions: {
      idle: 'Pendeta suci Cleric bergaya JRPG mengenakan jubah putih gading dan emas dengan mantel bahu biru langit, simbol cahaya suci di dada, memegang tongkat suci berujung lentera emas bercahaya hangat',
      walk: 'langkah tenang anggun dengan jubah putih emas terayun lembut sambil membawa tongkat suci',
      run: 'berlari sigap membantu rekan dengan jubah putih emas dan mantel biru langit berkibar rapi',
      attack: 'Mengayunkan tongkat suci melepaskan kilatan berkas cahaya emas murni ke arah musuh',
      skill: 'Sacred Heal & Divine Sanctuary: mengangkat tongkat suci tinggi memanggil pilar dan lingkaran sihir cahaya emas berkilau penuh partikel berkah penyembuh di sekeliling tubuh',
      defend: 'mengangkat tongkat suci di depan dada sambil memancarkan kubah perisai cahaya emas hangat yang melindungi tubuh',
      hurt: 'tersentak mundur singkat sambil memeluk tongkat suci dengan kilau cahaya meredup sesaat',
      death: 'lutut lemas berlutut lalu rebah tenang ke tanah dengan jubah putih terhampar dan tongkat suci tergeletak di samping',
    },
  },
  {
    folder: 'rogue',
    name: 'Rogue (Assassin)',
    category: 'player',
    roleSummary: 'Shadow Assassin · Twin Daggers',
    biome: 'Playable Hero Class',
    requiredAnimations: PLAYER_ANIMATIONS,
    descriptions: {
      idle: 'Pembunuh bayangan Rogue lincah bergaya JRPG, mengenakan jubah gelap ungu tua dan zirah kulit hitam ramping, syal penutup leher berkibar, membawa sepasang belati kembar bergerigi mengkilap dengan kilau racun ungu di kedua tangan',
      walk: 'langkah mengendap-endap ringan dan senyap dengan posisi tubuh sedikit merendah',
      run: 'berlari sangat cepat condong rendah ke depan ala ninja dengan kedua belati diarahkan ke belakang dan syal ungu berkibar tajam',
      attack: 'Tebasan cepat silang menggunakan kedua belati kembar disertai kilatan cahaya ungu tua dan percikan bayangan tajam',
      skill: 'Shadow Step & Phantom Execution: menyelubungi tubuh dengan kabut bayangan ungu pekat lalu melesatkan rangkaian sayatan kilat mematikan berjejak cahaya ungu neon',
      defend: 'menyilangkan kedua belati di depan dada dalam sikap tangkis rendah siap melompat menghindar',
      hurt: 'terhentak mundur gesit sambil menahan rasa sakit dengan tubuh sedikit membungkuk',
      death: 'kehilangan keseimbangan, jatuh berlutut lalu tumbang rata ke tanah dengan kedua belati terlepas dari genggaman',
    },
  },

  // ============================================================================
  // 2. TOWN NPCs (3) — Aetheria Town (0, 0) Safe Zone
  // ============================================================================
  {
    folder: 'npc-merchant-elara',
    name: 'Merchant Elara',
    category: 'npc',
    roleSummary: 'Town Item & Potion Shopkeeper (🪙 Shop)',
    biome: 'Aetheria Town · NW Market Square',
    requiredAnimations: NPC_ANIMATIONS,
    descriptions: {
      idle: 'Pedagang wanita ramah bernama Elara bergaya JRPG klasik, mengenakan jubah bertudung hijau zamrud-teal berlis bordir emas di atas tunik krem, sabuk kulit dengan kantong koin merah marun, rambut cokelat sebahu dengan sirklet emas berpermata zamrud, memegang koin emas berkilau di tangan kiri dengan ekspresi hangat',
    },
  },
  {
    folder: 'npc-blacksmith-doran',
    name: 'Blacksmith Doran',
    category: 'npc',
    roleSummary: 'Master Forge & Equipment Enhancer (⚒️ Enhance)',
    biome: 'Aetheria Town · NE Blacksmith Quarter',
    requiredAnimations: NPC_ANIMATIONS,
    descriptions: {
      idle: 'Pandai besi veteran bertubuh kekar berotot bernama Doran bergaya JRPG, mengenakan celemek kulit tempa cokelat tua tebal di atas tunik merah marun, sabuk perunggu, bandana tempa merah berlis emas di kepala, janggut perak keabu-abuan lebat, menyandarkan palu tempa baja besar berujung hangat membara di bahu kanan',
    },
  },
  {
    folder: 'npc-elder-kael',
    name: 'Elder Kael',
    category: 'npc',
    roleSummary: 'Adventurer Guild Elder & Quest Giver (📜 Quests)',
    biome: 'Aetheria Town · South Guild Hall Courtyard',
    requiredAnimations: NPC_ANIMATIONS,
    descriptions: {
      idle: 'Tetua bijaksana kepala guild bernama Elder Kael bergaya JRPG klasik, mengenakan jubah panjang biru indigo kerajaan berjuntai stola emas berkilau, rambut dan janggut perak panjang terawat, mahkota sirklet emas di dahi, memegang tongkat kayu ek kuno berujung bintang emas dengan bola cahaya biru cyan lembut di tangan kiri',
    },
  },

  // ============================================================================
  // 3. HUNTING ZONE MONSTERS & BOSSES (15)
  // ============================================================================

  // --- ZONE 1: EMERALD MEADOW (0, -1) · Lv. 1–10 ---
  {
    folder: 'meadow-slime',
    name: 'Meadow Slime',
    category: 'monster',
    roleSummary: 'Lv. 1–3 Melee Slime',
    biome: 'Emerald Meadow (0,-1)',
    requiredAnimations: MONSTER_ANIMATIONS,
    descriptions: {
      idle: 'Monster Slime padang rumput hijau zamrud semi-transparan berkilau bergaya JRPG klasik, tubuh bulat kenyal seperti jeli hijau cerah dengan kilau cahaya putih di puncak kepala dan sepasang mata bulat hitam imut berkilau',
      walk: 'gerakan melompat-lompat kecil kenyal (squash and stretch) maju di permukaan tanah',
      attack: 'Meluncur menubruk ke depan dengan tubuh jeli memanjang tajam dan percikan tetesan lendir hijau zamrud berkilau',
      hurt: 'tubuh jeli tertekan gepeng sesaat dan bergetar dengan riak gelombang akibat benturan',
      death: 'tubuh jeli meleleh pecah menjadi genangan lendir hijau zamrud pipih di tanah yang tidak bergerak',
    },
  },
  {
    folder: 'goblin',
    name: 'Forest Goblin',
    category: 'monster',
    roleSummary: 'Lv. 4–6 Melee Goblin Raider',
    biome: 'Emerald Meadow (0,-1)',
    requiredAnimations: MONSTER_ANIMATIONS,
    descriptions: {
      idle: 'Monster Forest Goblin berkulit hijau zaitun bertelinga panjang runcing bergaya JRPG, mengenakan rompi kulit usang dan kain pinggang cokelat, mata kuning licik, memegang belati/pentungan kayu berpaku besi',
      walk: 'langkah membungkuk gesit dan licik dengan senjata diayun rendah',
      attack: 'Ayunan cepat belati besi kasar ke depan dengan kilatan tebasan kuning pucat',
      hurt: 'tersentak mundur dengan telinga terlipat dan ekspresi meringis menahan hantaman',
      death: 'terpelanting mundur lalu tumbang telentang tak bergerak di tanah dengan senjata terlepas',
    },
  },
  {
    folder: 'wild-boar',
    name: 'Wild Boar',
    category: 'monster',
    roleSummary: 'Lv. 6–8 Charger Beast',
    biome: 'Emerald Meadow (0,-1)',
    requiredAnimations: MONSTER_ANIMATIONS,
    descriptions: {
      idle: 'Monster Babi Hutan Liar (Wild Boar) bertubuh kekar berbulu cokelat tua tebal dengan surai duri kasar di punggung, sepasang taring gading putih melengkung tajam di moncong, dan mata merah menyala galak bergaya JRPG',
      walk: 'derap empat kaki pendek berat namun lincah dengan kepala sedikit menunduk siap menyeruduk',
      attack: 'Serudukan buas menundukkan kepala penuh tenaga ke depan dengan taring gading berkilau dan kepulan debu hantaman',
      hurt: 'kepala terangkat tersentak mundur sambil menghentakkan kaki depan akibat terkena serangan',
      death: 'kaki tertekuk lemas lalu tumbang miring ke samping di tanah tidak bergerak',
    },
  },
  {
    folder: 'goblin-archer',
    name: 'Goblin Archer',
    category: 'monster',
    roleSummary: 'Lv. 8–10 Ranged Arrow Skirmisher',
    biome: 'Emerald Meadow (0,-1)',
    requiredAnimations: MONSTER_ANIMATIONS,
    descriptions: {
      idle: 'Monster Goblin Pemanah berkulit hijau tua bertelinga panjang runcing mengenakan tudung dan tunik kain lumut hijau gelap, mata kuning tajam, membawa tabung panah kasar di punggung dan memegang busur kayu lengkung sederhana',
      walk: 'langkah ringan membungkuk waspada sambil membawa busur siap tembak',
      attack: 'Menarik tali busur kayu kasar dengan cepat dan menembakkan anak panah berujung kilatan kuning keemasan',
      hurt: 'tersentak ke belakang sambil memegangi busur dengan tudung sedikit terangkat',
      death: 'jatuh terhuyung ke belakang lalu roboh telentang di tanah dengan busur terlepas di samping',
    },
  },

  // --- ZONE 2: WHISPERING WOODS (1, 0) · Lv. 11–20 ---
  {
    folder: 'shadow-wolf',
    name: 'Shadow Wolf',
    category: 'monster',
    roleSummary: 'Lv. 11–14 Fast Charger Beast',
    biome: 'Whispering Woods (1,0)',
    requiredAnimations: MONSTER_ANIMATIONS,
    descriptions: {
      idle: 'Monster Serigala Bayangan (Shadow Wolf) ramping dan buas berbulu biru malam gelap keunguan dengan surai kabut bayangan di leher dan ekor, telinga runcing tegak, taring putih tajam, serta mata biru cyan menyala terang bergaya JRPG',
      walk: 'langkah lari mengendap cepat empat kaki dengan tubuh rendah dan ekor bayangan melambai',
      attack: 'Loncatan terkaman cakar dan gigitan buas ke depan disertai jejak cahaya biru cyan dan asap bayangan gelap',
      hurt: 'tersentak mundur dengan bulu punggung meremang dan tubuh meringkuk sesaat',
      death: 'jatuh merosot miring ke tanah dengan mata cyan padam dan tubuh serigala terbaring diam',
    },
  },
  {
    folder: 'hobgoblin-marauder',
    name: 'Hobgoblin Marauder',
    category: 'monster',
    roleSummary: 'Lv. 14–16 Heavy Melee Raider',
    biome: 'Whispering Woods (1,0)',
    requiredAnimations: MONSTER_ANIMATIONS,
    descriptions: {
      idle: 'Monster Hobgoblin Marauder bertubuh lebih besar dan berotot dari goblin biasa, kulit merah bata gelap, mengenakan pelat zirah baja kasar dengan pelindung bahu merah marun berduri, mata kuning menyala, menggenggam golok perang baja berat',
      walk: 'langkah berat garang dan mantap dengan golok perang baja disiapkan di tangan',
      attack: 'Ayunan tebasan berat golok perang baja dari atas ke samping dengan kilatan merah-oranye keras',
      hurt: 'terhentak mundur singkat sambil menahan benturan dengan bahu berzirah',
      death: 'lutut menghantam tanah lalu roboh telungkup berat dengan golok perang jatuh di sisinya',
    },
  },
  {
    folder: 'moss-treant',
    name: 'Moss Treant',
    category: 'monster',
    roleSummary: 'Lv. 16–18 Giant Tank AoE',
    biome: 'Whispering Woods (1,0)',
    size: 'large',
    requiredAnimations: CASTER_OR_BOSS_ANIMATIONS,
    descriptions: {
      idle: 'Monster Pohon Purba raksasa Moss Treant bergaya JRPG, batang kayu tua cokelat gelap bertekstur akar kokoh dengan mahkota dedaunan dan lumut hijau zamrud lebat di bahu dan kepala, mata hijau bercahaya mistis, serta inti kristal hutan berpendar di tengah dada',
      walk: 'langkah raksasa berat lamban menghentakkan kaki akar kayu dengan dedaunan lumut bergoyang',
      attack: 'Ayunan hantaman lengan dahan kayu besar ke depan yang memicu serpihan daun dan retakan energi hijau zamrud',
      skill: 'Root Slam AoE: mengangkat kedua lengan dahan tinggi lalu menghantamkan ke tanah memancarkan gelombang akar dan cahaya zamrud melingkar di dalam batas sel',
      hurt: 'batang tubuh kayu bergetar keras dengan beberapa helai daun dan serbuk lumut rontok sesaat',
      death: 'batang kayu tua retak lalu roboh tumbang berat ke samping dengan cahaya mata hijau meredup padam',
    },
  },
  {
    folder: 'venom-spider',
    name: 'Venom Spider',
    category: 'monster',
    roleSummary: 'Lv. 18–20 Ranged Poison Arachnid',
    biome: 'Whispering Woods (1,0)',
    requiredAnimations: MONSTER_ANIMATIONS,
    descriptions: {
      idle: 'Monster Laba-Laba Beracun (Venom Spider) besar bergaya JRPG dengan 6-8 kaki araknida panjang tajam berwarna ungu kehitaman, abdomen bulat besar bermotif hijau racun berpendar terang, taring meneteskan bisa, dan beberapa mata hijau neon menyala',
      walk: 'gerakan merayap cepat lincah mengangkat kaki-kaki araknida secara bergantian',
      attack: 'Mengangkat kaki depan lalu menyemburkan bola racun hijau asam neon bercahaya dari taringnya ke arah depan',
      hurt: 'tubuh araknida meringkuk mundur sesaat dengan kaki-kaki terangkat tegang',
      death: 'kaki-kaki laba-laba melengkung kaku ke atas saat tubuh terbalik/roboh diam di tanah',
    },
  },

  // --- ZONE 3: CRIMSON RUINS (0, 1) · Lv. 21–30 ---
  {
    folder: 'skeleton-knight',
    name: 'Skeleton Knight',
    category: 'monster',
    roleSummary: 'Lv. 21–24 Armored Undead Melee',
    biome: 'Crimson Ruins (0,1)',
    requiredAnimations: MONSTER_ANIMATIONS,
    descriptions: {
      idle: 'Monster Ksatria Tengkorak (Skeleton Knight) bergaya JRPG klasik, rangka tulang putih gading kuno mengenakan zirah dada baja tua berkarat, tengkorak dengan rongga mata menyala api merah menyala, memegang perisai baja retak di satu tangan dan pedang panjang baja di tangan lainnya',
      walk: 'langkah kaku tegap berderak mengenakan zirah baja tua dengan pedang dan perisai siaga',
      attack: 'Tusukan dan tebasan pedang panjang baja yang tajam disertai kilatan aura merah kelam',
      hurt: 'rangka tulang dan zirah tersentak mundur bergetar hebat saat terkena pukulan',
      death: 'rangka tulang tengkorak dan potongan zirah ambruk berserakan diam membentuk tumpukan di tanah',
    },
  },
  {
    folder: 'flame-cultist',
    name: 'Flame Cultist',
    category: 'monster',
    roleSummary: 'Lv. 24–27 Ranged Fireball Caster',
    biome: 'Crimson Ruins (0,1)',
    requiredAnimations: CASTER_OR_BOSS_ANIMATIONS,
    descriptions: {
      idle: 'Monster Kultis Api (Flame Cultist) misterius bergaya JRPG, mengenakan jubah panjang merah crimson tua bertudung runcing dengan stola bordir emas kuno, wajah tersembunyi bayangan gelap dengan sepasang mata menyala oranye bara, memegang bola api menyala di telapak tangan terulur',
      walk: 'langkah meluncur tenang misterius dengan ujung jubah merah crimson terseret lembut',
      attack: 'Mengayunkan tangan terulur melempar proyektil bola api oranye keemasan membara dengan percikan bara',
      skill: 'Crimson Flame Ritual: mengangkat kedua tangan tinggi memanggil pusaran lidah api merah-oranye dan lingkaran rune bara menyala di sekeliling tubuh sebelum meledakkannya ke depan',
      hurt: 'tersentak ke belakang dengan tudung tersibak dan bara api di tangan meredup sesaat',
      death: 'terjatuh berlutut lalu rebah miring ke tanah diselimuti jubah merah crimson dengan bara api padam',
    },
  },
  {
    folder: 'orc-berserker',
    name: 'Orc Berserker',
    category: 'monster',
    roleSummary: 'Lv. 27–29 Heavy Melee Brute',
    biome: 'Crimson Ruins (0,1)',
    size: 'large',
    requiredAnimations: MONSTER_ANIMATIONS,
    descriptions: {
      idle: 'Monster Orc Berserker bertubuh besar kekar berotot kulit hijau tua dengan taring bawah menonjol, mengenakan pelat zirah baja berat dan pelindung bahu merah darah berduri, mata kuning buas, menggenggam kapak perang dua bilah baja besar',
      walk: 'langkah berat menghentak beringas condong ke depan dengan kapak perang besar siap ayun',
      attack: 'Tebasan brutal kapak perang besar berkekuatan penuh dengan jejak kilatan merah membara dan percikan hantaman',
      hurt: 'tubuh kekar terhentak mundur sambil menggeram marah menahan dampak serangan',
      death: 'jatuh berlutut berat lalu roboh tengkurap menghantam tanah dengan kapak perang terlepas di samping',
    },
  },
  {
    folder: 'boss-orc-horn',
    name: 'Orc Warlord (Zone Boss)',
    category: 'boss',
    roleSummary: 'Lv. 30 Crimson Ruins Boss · Giant War Axe',
    biome: 'Crimson Ruins (0,1) · Boss Arena',
    size: 'boss',
    requiredAnimations: CASTER_OR_BOSS_ANIMATIONS,
    descriptions: {
      idle: 'Boss Orc Warlord raksasa bertanduk besi besar bergaya JRPG, tubuh masif berotot berkulit hijau gelap, mengenakan zirah hitam berduri berlis emas dengan jubah perang merah-ungu sobek, memegang kapak perang raksasa membara',
      walk: 'langkah berat menggetarkan tanah ala panglima perang raksasa dengan kapak besar terjaga',
      attack: 'Hantaman kapak perang raksasa dengan gelombang kejut api merah dan percikan bara menyala',
      skill: 'Warlord Earthshatter: mengangkat kapak perang raksasa tinggi membara aura api merah-emas lalu menghantamkannya ke tanah menciptakan ledakan gelombang kejut dahsyat di dalam batas sel',
      hurt: 'tubuh boss raksasa terhentak mundur berat sambil menahan guncangan keras pada zirah hitamnya',
      death: 'boss raksasa terhuyung, berlutut dengan kapak tertancap lalu roboh tumbang masif tak bergerak di tanah',
    },
  },

  // --- ZONE 4: MISTY HIGHLANDS (-1, 0) · Lv. 31–40 ---
  {
    folder: 'crystal-golem',
    name: 'Crystal Golem',
    category: 'monster',
    roleSummary: 'Lv. 31–35 Giant Tank AoE',
    biome: 'Misty Highlands (-1,0)',
    size: 'large',
    requiredAnimations: CASTER_OR_BOSS_ANIMATIONS,
    descriptions: {
      idle: 'Monster Golem Kristal raksasa (Crystal Golem) bergaya JRPG, tubuh besar tersusun dari bongkahan batu kristal ametis ungu tua berkilau dengan paku kristal biru cyan tajam menjulang di kedua bahu, inti energi cyan menyala terang di dada, dan visor cahaya cyan di kepala',
      walk: 'langkah raksasa kaku dan berat menghentak dengan lengan batu kristal terayun mantap',
      attack: 'Pukulan tinju batu kristal masif ke depan dengan pancaran serpihan cahaya ungu dan biru cyan',
      skill: 'Crystal Quake AoE: menghimpun energi biru cyan terang di inti dada lalu menghantamkan kedua tinju kristal ke tanah memancarkan ledakan duri kristal melingkar di dalam sel',
      hurt: 'tubuh batu kristal bergetar kuat dengan kilatan retakan cahaya cyan sesaat',
      death: 'inti cahaya cyan meredup padam lalu bongkahan tubuh kristal runtuh ambruk diam di tanah',
    },
  },
  {
    folder: 'storm-wraith',
    name: 'Storm Wraith',
    category: 'monster',
    roleSummary: 'Lv. 35–38 Ranged Lightning Spirit',
    biome: 'Misty Highlands (-1,0)',
    requiredAnimations: CASTER_OR_BOSS_ANIMATIONS,
    descriptions: {
      idle: 'Monster Roh Badai melayang (Storm Wraith) bergaya JRPG, sosok spektral tanpa kaki dengan jubah bayangan biru malam terkoyak melayang di udara, kepala berselubung aura petir biru cyan bercahaya dengan sepasang mata putih menyala terang, dikelilingi percikan kilat petir listrik di sekitar kedua tangan',
      walk: 'gerakan melayang meluncur halus di udara dengan ujung jubah bayangan berkibar dan percikan petir kecil',
      attack: 'Mengulurkan tangan spektral melesatkan sambaran tombak petir biru cyan dan putih menyilaukan ke depan',
      skill: 'Tempest Lightning Burst: mengangkat kedua tangan mengumpulkan bola badai petir listrik biru putih yang berderak keras di sekeliling tubuh lalu melepaskan ledakan petir kuat',
      hurt: 'wujud spektral bergetar buyar sesaat dengan percikan listrik tak beraturan saat terkena hantaman',
      death: 'aura petir padam seketika, tubuh roh badai kolaps melemah lalu lenyap mengendap rata menjadi sisa jubah gelap diam di bawah sel',
    },
  },
  {
    folder: 'ancient-highland-guardian',
    name: 'Ancient Highland Guardian (World Boss)',
    category: 'boss',
    roleSummary: 'Lv. 40 Misty Highlands World Boss Titan',
    biome: 'Misty Highlands (-1,0) · World Boss Sanctum',
    size: 'boss',
    requiredAnimations: CASTER_OR_BOSS_ANIMATIONS,
    descriptions: {
      idle: 'World Boss Titan kuno megah bernama Ancient Highland Guardian bergaya JRPG, raksasa penjaga berzirah pelat baja kuno dan kristal ungu kerajaan berhias mahkota pelat emas di bahu, sepasang tanduk kristal biru cyan bercahaya menjulang tinggi di kepala, inti bintang badai putih-cyan berpendar terang di dada, dan visor cahaya emas menyala berwibawa',
      walk: 'langkah raksasa perkasa penuh wibawa yang menggetarkan bumi dengan aura kristal cyan berpendar halus',
      attack: 'Ayunan hantaman lengan titan berbalut energi petir cyan dan kilatan cahaya emas yang menghancurkan ke depan',
      skill: 'Highland Cataclysm: mengangkat kedua tangan titan memanggil pusaran badai kristal cyan dan cahaya emas memancar dari inti dada lalu melepaskan ledakan energi suci badai dahsyat di dalam batas sel',
      hurt: 'tubuh titan berzirah kristal terhentak berat sesaat dengan percikan energi cyan memancar dari sambungan zirah',
      death: 'cahaya inti dada dan tanduk kristal meredup padam, titan raksasa berlutut berat lalu tumbang roboh megah tidak bergerak di tanah',
    },
  },
];

interface ParsedArgs {
  readonly regenerateAll: boolean;
  readonly help: boolean;
  readonly onlyFolders: Set<string> | null;
}

function parseArgs(argv: readonly string[]): ParsedArgs {
  let regenerateAll = false;
  let help = false;
  let onlyFolders: Set<string> | null = null;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--all' || arg === '-a') {
      regenerateAll = true;
    } else if (arg === '--help' || arg === '-h') {
      help = true;
    } else if (arg.startsWith('--only=')) {
      const list = arg
        .slice('--only='.length)
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      onlyFolders = new Set(list);
    } else if (arg === '--only') {
      const next = argv[i + 1] ?? '';
      const list = next
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      onlyFolders = new Set(list);
      i++;
    }
  }

  return { regenerateAll, help, onlyFolders };
}

function printHelp(): void {
  console.log(`MISSING SPRITE PROMPT BATCH GENERATOR

Penggunaan:
  npm run generate:prompt:missing
  npm run generate:prompt:missing -- --all
  npm run generate:prompt:missing -- --only=warrior,meadow-slime

Opsi:
  -a, --all             Regenerasi prompts.md untuk SEMUA animasi wajib (termasuk yang .png-nya sudah ada)
      --only=<folders>  Filter folder sprite tertentu (pisahkan dengan koma)
  -h, --help            Tampilkan panduan ini
`);
}

async function fileExists(targetPath: string): Promise<boolean> {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

interface AuditEntry {
  readonly spec: CharacterPromptSpec;
  readonly existingPngs: AnimationType[];
  readonly missingPngs: AnimationType[];
  readonly generatedAnims: AnimationType[];
  readonly status: 'complete' | 'partial' | 'missing';
  readonly promptsFileRelPath: string | null;
}

function buildPromptsMarkdown(
  spec: CharacterPromptSpec,
  existingPngs: readonly AnimationType[],
  animsToGenerate: readonly AnimationType[],
  regenerateAll: boolean,
): string {
  const sizeSpec = parseSpriteSize(spec.size);
  const sizeLabel = sizeSpec
    ? `${sizeSpec.frameWidth}x${sizeSpec.frameHeight} px per cell (${sizeSpec.sheetWidth}x${sizeSpec.sheetHeight} px total 4x8 sheet · preset \`${spec.size}\`)`
    : 'Default standard character scale (64x64 px per cell · 256x512 px total 4x8 sheet)';

  const existingSummary =
    existingPngs.length > 0
      ? existingPngs.map((a) => `\`${a}.png\``).join(', ')
      : '_None yet_';

  const generatedSummary = animsToGenerate.map((a) => `\`${a}.png\``).join(', ');
  const hasNonIdle = animsToGenerate.some((a) => a !== 'idle');

  const lines: string[] = [
    `# Sprite Sheet Prompts — ${spec.name}`,
    '',
    `- **Sprite Folder:** \`public/sprites/${spec.folder}/\``,
    `- **Category:** ${spec.category.toUpperCase()} · ${spec.roleSummary}`,
    `- **Zone / Context:** ${spec.biome}`,
    `- **Grid & Cell Size:** ${sizeLabel}`,
    `- **Existing Manual PNGs:** ${existingSummary}`,
    `- **Prompts Included (${regenerateAll ? 'ALL required animations' : 'Missing animations only'}):** ${generatedSummary}`,
    '',
  ];

  if (hasNonIdle) {
    lines.push(
      `> **Workflow Tip:** For all non-\`idle\` animations below, attach \`public/sprites/${spec.folder}/idle.png\` as the **MASTER REFERENCE** image in your AI image generator so character design, proportions, palette, and 8-direction row order stay 100% locked.`,
      '',
    );
  }

  lines.push('---', '');

  animsToGenerate.forEach((anim, idx) => {
    const cfg = getAnimationConfig(anim);
    const customValue = spec.descriptions[anim];
    const promptText = generatePrompt(anim, customValue, { size: spec.size });
    const targetRelPath = `public/sprites/${spec.folder}/${anim}.png`;

    lines.push(
      `## ${idx + 1}. ${cfg.displayName} — ${cfg.animationHeading}`,
      '',
      `**Save image as:** \`${targetRelPath}\``,
      '',
      '```text',
      promptText,
      '```',
      '',
    );
  });

  return `${lines.join('\n').trimEnd()}\n`;
}

async function run(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    printHelp();
    return;
  }

  const spritesRoot = path.resolve(process.cwd(), 'public', 'sprites');
  const targets = args.onlyFolders
    ? GAME_CHARACTER_CATALOG.filter((c) => args.onlyFolders!.has(c.folder.toLowerCase()))
    : GAME_CHARACTER_CATALOG;

  if (targets.length === 0) {
    console.error('Tidak ada karakter yang cocok dengan filter --only.');
    process.exit(1);
  }

  const results: AuditEntry[] = [];

  for (const spec of targets) {
    const charDir = path.join(spritesRoot, spec.folder);
    const existingPngs: AnimationType[] = [];
    const missingPngs: AnimationType[] = [];

    for (const anim of spec.requiredAnimations) {
      const pngPath = path.join(charDir, `${anim}.png`);
      if (await fileExists(pngPath)) {
        existingPngs.push(anim);
      } else {
        missingPngs.push(anim);
      }
    }

    const status: AuditEntry['status'] =
      missingPngs.length === 0
        ? 'complete'
        : existingPngs.length > 0
          ? 'partial'
          : 'missing';

    const animsToGenerate = args.regenerateAll ? [...spec.requiredAnimations] : missingPngs;
    let promptsFileRelPath: string | null = null;

    if (animsToGenerate.length > 0) {
      await fs.mkdir(charDir, { recursive: true });
      const mdContent = buildPromptsMarkdown(spec, existingPngs, animsToGenerate, args.regenerateAll);
      const mdAbsPath = path.join(charDir, 'prompts.md');
      await fs.writeFile(mdAbsPath, mdContent, 'utf8');
      promptsFileRelPath = path.relative(process.cwd(), mdAbsPath);
    }

    results.push({
      spec,
      existingPngs,
      missingPngs,
      generatedAnims: animsToGenerate,
      status,
      promptsFileRelPath,
    });
  }

  const complete = results.filter((r) => r.status === 'complete');
  const partial = results.filter((r) => r.status === 'partial');
  const missing = results.filter((r) => r.status === 'missing');
  const totalGeneratedPrompts = results.reduce((sum, r) => sum + r.generatedAnims.length, 0);
  const totalFilesWritten = results.filter((r) => r.promptsFileRelPath !== null).length;

  const divider = '='.repeat(78);
  console.log('');
  console.log(divider);
  console.log(
    `SPRITE AUDIT & MISSING PROMPT REPORT (${args.regenerateAll ? 'MODE: --all' : 'MODE: missing only'})`,
  );
  console.log(divider);

  console.log(`\n✅ COMPLETE (${complete.length}/${results.length}) — All required manual .png sprites present:`);
  if (complete.length === 0) {
    console.log('   (None yet)');
  } else {
    for (const r of complete) {
      console.log(
        `   ✅ ${r.spec.name} [${r.spec.folder}] — ${r.existingPngs.join(', ')}${
          r.promptsFileRelPath ? ` -> regenerated ${r.promptsFileRelPath}` : ''
        }`,
      );
    }
  }

  console.log(`\n⚠️ PARTIAL (${partial.length}/${results.length}) — Some manual .png sprites exist, missing prompts generated:`);
  if (partial.length === 0) {
    console.log('   (None)');
  } else {
    for (const r of partial) {
      console.log(
        `   ⚠️  ${r.spec.name} [${r.spec.folder}] (${r.spec.category})`,
      );
      console.log(`       Have:    ${r.existingPngs.join(', ')}`);
      console.log(`       Missing: ${r.missingPngs.join(', ')}`);
      if (r.promptsFileRelPath) {
        console.log(`       Prompts: ${r.promptsFileRelPath}`);
      }
    }
  }

  console.log(`\n❌ MISSING (${missing.length}/${results.length}) — Zero manual .png sprites yet, prompts.md created:`);
  if (missing.length === 0) {
    console.log('   (None)');
  } else {
    for (const r of missing) {
      const sizeTag = r.spec.size ? ` · size=${r.spec.size}` : '';
      console.log(
        `   ❌ ${r.spec.name} [${r.spec.folder}] (${r.spec.category}${sizeTag})`,
      );
      console.log(`       Missing: ${r.missingPngs.join(', ')}`);
      if (r.promptsFileRelPath) {
        console.log(`       Prompts: ${r.promptsFileRelPath}`);
      }
    }
  }

  console.log('');
  console.log(divider);
  console.log(
    `SUMMARY: ${results.length} characters audited | ✅ ${complete.length} complete | ⚠️ ${partial.length} partial | ❌ ${missing.length} missing`,
  );
  console.log(
    `OUTPUT:  ${totalFilesWritten} prompts.md files written | ${totalGeneratedPrompts} ready-to-copy prompts generated`,
  );
  console.log(divider);
  console.log('');
}

run().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  console.error(`\n[Error] Failed to generate missing sprite prompts: ${message}\n`);
  process.exit(1);
});

export interface ThemePhoto {
  id: string
  /** Path relatif terhadap folder backgrounds/ di root extension. */
  file: string
  title: string
  credit: string
}

export type ThemeId = 'alam' | 'anime' | 'kota' | 'antariksa' | 'minimal' | 'ghibli' | 'frieren' | 'custom'

export interface Theme {
  id: ThemeId
  name: string
  description: string
  photos: ThemePhoto[]
}

const alamPhotos: ThemePhoto[] = [
  { id: '1015', file: '1015.jpg', title: 'Fjord biru', credit: 'Alexey Topolyanskiy' },
  { id: '1016', file: '1016.jpg', title: 'Tebing batu senja', credit: 'Philippe Wuyts' },
  { id: '1018', file: '1018.jpg', title: 'Bukit hijau berkabut', credit: 'Andrew Ridley' },
  { id: '1019', file: '1019.jpg', title: 'Badai di atas laut', credit: 'Patrick Fore' },
  { id: '1035', file: '1035.jpg', title: 'Air terjun dan pelangi', credit: 'Jared Erondu' },
  { id: '1036', file: '1036.jpg', title: 'Kemah di pegunungan salju', credit: 'Wolfgang Lutz' },
  { id: '1039', file: '1039.jpg', title: 'Air terjun di hutan hijau', credit: 'Andrew Coelho' },
  { id: '1041', file: '1041.jpg', title: 'Ombak besar', credit: 'Tim Marshall' },
  { id: '1043', file: '1043.jpg', title: 'Lembah dan hutan pinus', credit: 'Christian Joudrey' },
  { id: '1044', file: '1044.jpg', title: 'Sungai berkabut', credit: 'Steve Carter' },
  { id: '1050', file: '1050.jpg', title: 'Tebing laut', credit: 'Joseph Barrientos' },
  { id: '1053', file: '1053.jpg', title: 'Ombak dari atas', credit: 'Anna Popović' },
]

const animePhotos: ThemePhoto[] = [
  { id: '9mjoy1', file: 'anime/9mjoy1.webp', title: 'Gerbang sakura di tepi danau', credit: 'ArtStation via Wallhaven' },
  { id: 'x6128o', file: 'anime/x6128o.webp', title: 'Langit biru di perlintasan kereta', credit: 'Pixiv via Wallhaven' },
  { id: '571998', file: 'anime/571998.webp', title: 'Bumi dilihat dari bulan', credit: 'Wallhaven' },
  { id: 'gpzve7', file: 'anime/gpzve7.webp', title: 'Jendela pesawat luar angkasa', credit: 'Echosdoodle via Wallhaven' },
  { id: 'yjk6ml', file: 'anime/yjk6ml.webp', title: 'Senja di tepi laut', credit: 'Hangmoon via Wallhaven' },
  { id: '72vwpo', file: 'anime/72vwpo.webp', title: 'Ladang bunga matahari', credit: 'Pixiv via Wallhaven' },
  { id: '72yzje', file: 'anime/72yzje.webp', title: 'Pantai bercahaya di malam hari', credit: 'Pixiv via Wallhaven' },
  { id: '96l5xd', file: 'anime/96l5xd.webp', title: 'Padang rumput di hutan', credit: 'Wallhaven' },
  { id: 'wy6vqx', file: 'anime/wy6vqx.webp', title: 'Kota malam berbintang', credit: 'Pixiv via Wallhaven' },
  { id: 'gwdvxq', file: 'anime/gwdvxq.webp', title: 'Kanal sakura', credit: 'X via Wallhaven' },
  { id: 'w55m8x', file: 'anime/w55m8x.webp', title: 'Siluet di bawah langit berbintang', credit: 'Pixiv via Wallhaven' },
  { id: 'oxv6gl', file: 'anime/oxv6gl.webp', title: 'Musim gugur di kuil', credit: 'Pixiv via Wallhaven' },
]

const kotaPhotos: ThemePhoto[] = [
  { id: '1029', file: 'kota/1029.webp', title: 'Central Park dan skyline New York', credit: 'Freddie Marriage' },
  { id: '1033', file: 'kota/1033.webp', title: 'Stasiun transit modern', credit: 'Erez Attias' },
  { id: '1047', file: 'kota/1047.webp', title: 'Gang bata tua', credit: 'Sergee Bee' },
  { id: '1048', file: 'kota/1048.webp', title: 'Gedung tinggi dari bawah', credit: 'Anthony Delanoix' },
  { id: '1054', file: 'kota/1054.webp', title: 'Fasad apartemen tua', credit: 'Sérgio Rola' },
  { id: '1065', file: 'kota/1065.webp', title: 'Gang menuju laut', credit: 'Bertrand Zuchuat' },
  { id: '1067', file: 'kota/1067.webp', title: 'Skyline kota saat senja', credit: 'Kevin Young' },
  { id: '1071', file: 'kota/1071.webp', title: 'Mobil klasik di jalan kota', credit: 'Tim Stief' },
  { id: '1075', file: 'kota/1075.webp', title: 'Menara CN di antara gedung', credit: 'Verne Ho' },
  { id: '1078', file: 'kota/1078.webp', title: 'Jendela apartemen di malam hari', credit: 'Vladimir Kudinov' },
  { id: '1081', file: 'kota/1081.webp', title: 'Puncak gedung piramida', credit: 'Julien Moreau' },
  { id: '1063', file: 'kota/1063.webp', title: 'Terowongan jalan di hutan', credit: 'Alexandre Perotto' },
]

const antariksaPhotos: ThemePhoto[] = [
  { id: 'PIA04921', file: 'antariksa/PIA04921.webp', title: 'Galaksi Andromeda', credit: 'NASA' },
  { id: 'PIA12348', file: 'antariksa/PIA12348.webp', title: 'Panorama pusat Bima Sakti', credit: 'NASA' },
  { id: 'PIA14417', file: 'antariksa/PIA14417.webp', title: 'Nebula Dumbbell', credit: 'NASA' },
  { id: 'PIA26276', file: 'antariksa/PIA26276.webp', title: 'Wajah inframerah Andromeda', credit: 'NASA' },
  { id: 'as08-14-2383', file: 'antariksa/as08-14-2383.webp', title: 'Earthrise Apollo 8', credit: 'NASA' },
  { id: 'PIA21439', file: 'antariksa/PIA21439.webp', title: 'Cassini di dekat Saturnus', credit: 'NASA' },
  { id: 'GSFC_20171208_Archive_e000842', file: 'antariksa/GSFC_20171208_Archive_e000842.webp', title: 'Pilar Penciptaan', credit: 'NASA' },
  { id: 'GSFC_20171208_Archive_e002076', file: 'antariksa/GSFC_20171208_Archive_e002076.webp', title: 'Pegunungan Carina', credit: 'NASA' },
  { id: 'iss030e119777', file: 'antariksa/iss030e119777.webp', title: 'Aurora dilihat dari ISS', credit: 'NASA' },
  { id: 'GSFC_20171208_Archive_e001955', file: 'antariksa/GSFC_20171208_Archive_e001955.webp', title: 'Jantung Nebula Lagoon', credit: 'NASA' },
  { id: 'PIA03606', file: 'antariksa/PIA03606.webp', title: 'Nebula Kepiting', credit: 'NASA' },
  { id: 'iss040e124583', file: 'antariksa/iss040e124583.webp', title: 'Aurora dari stasiun luar angkasa', credit: 'NASA' },
]

const ghibliPhotos: ThemePhoto[] = [
  { id: '0pk2yp', file: 'ghibli/0pk2yp.webp', title: 'Kastil Howl melayang', credit: 'Studio Ghibli via Wallhaven' },
  { id: '1p2ojg', file: 'ghibli/1p2ojg.webp', title: 'Perjalanan laut di malam hari', credit: 'Studio Ghibli via Wallhaven' },
  { id: '6dzvzw', file: 'ghibli/6dzvzw.webp', title: 'Bukit hijau menuju desa', credit: 'Wallhaven' },
  { id: '7pqyqe', file: 'ghibli/7pqyqe.webp', title: 'Kota perbukitan yang damai', credit: 'Wallhaven' },
  { id: '85mk1k', file: 'ghibli/85mk1k.webp', title: 'Pulau kecil di tengah laut', credit: 'Wallhaven' },
  { id: '96lx71', file: 'ghibli/96lx71.webp', title: 'Jalan setapak di hutan', credit: 'Wallhaven' },
  { id: '9dz1e8', file: 'ghibli/9dz1e8.webp', title: 'Bersantai di bukit rumput', credit: 'Wallhaven' },
  { id: 'qz1k95', file: 'ghibli/qz1k95.webp', title: 'Kiki terbang saat senja', credit: 'Stephen Njoto via Wallhaven' },
  { id: 'r2oy3w', file: 'ghibli/r2oy3w.webp', title: 'Penerbangan malam di atas kota', credit: 'ricodz via Wallhaven' },
  { id: 'vg8mo8', file: 'ghibli/vg8mo8.webp', title: 'Hutan lebat yang sunyi', credit: 'Wallhaven' },
  { id: 'x621xo', file: 'ghibli/x621xo.webp', title: 'Rumah kecil di pulau danau', credit: 'Wallhaven' },
  { id: 'yx5kml', file: 'ghibli/yx5kml.webp', title: 'Totoro di puncak pohon', credit: 'Studio Ghibli via Wallhaven' },
]

const frierenPhotos: ThemePhoto[] = [
  { id: '2yj9mx', file: 'frieren/2yj9mx.webp', title: 'Frieren di bawah laut', credit: 'Pixiv via Wallhaven' },
  { id: 'gpl8d3', file: 'frieren/gpl8d3.webp', title: 'Pohon raksasa ungu saat senja', credit: 'Pixiv via Wallhaven' },
  { id: 'gpvq63', file: 'frieren/gpvq63.webp', title: 'Gadis dan bunga di padang senja', credit: 'Pixiv via Wallhaven' },
  { id: 'lyjvl2', file: 'frieren/lyjvl2.webp', title: 'Bersantai di sofa hangat', credit: 'Pixiv via Wallhaven' },
  { id: 'o5zrj7', file: 'frieren/o5zrj7.webp', title: 'Reruntuhan dan bunga biru', credit: 'Pixiv via Wallhaven' },
  { id: 'ogdrk5', file: 'frieren/ogdrk5.webp', title: 'Lantera di pegunungan bersalju', credit: 'Morimori via Wallhaven' },
  { id: 'p967oe', file: 'frieren/p967oe.webp', title: 'Berkemah dengan van di pegunungan', credit: 'Bilibili via Wallhaven' },
  { id: 'vq3ykl', file: 'frieren/vq3ykl.webp', title: 'Roh hutan di aliran sungai', credit: 'Pixiv via Wallhaven' },
  { id: '9depzk', file: 'frieren/9depzk.webp', title: 'Frieren duduk di bawah cahaya bintang', credit: 'Pixiv via Wallhaven' },
  { id: 'e8y51o', file: 'frieren/e8y51o.webp', title: 'Trio pahlawan di ladang bunga', credit: 'Pixiv via Wallhaven' },
  { id: 'kxmx71', file: 'frieren/kxmx71.webp', title: 'Bersantai di tepi sungai bunga', credit: 'GGAC via Wallhaven' },
  { id: '6dxq67', file: 'frieren/6dxq67.webp', title: 'Pintu hijau di rumah pedesaan', credit: 'Pixiv via Wallhaven' },
]

const minimalPhotos: ThemePhoto[] = [
  { id: '1031', file: 'minimal/1031.webp', title: 'Menatap pencakar langit', credit: 'Mike Wilson' },
  { id: '1049', file: 'minimal/1049.webp', title: 'Batu tenang di laut', credit: 'Rosan Harmens' },
  { id: '1051', file: 'minimal/1051.webp', title: 'Dermaga danau pagi hari', credit: 'Ales Krivec' },
  { id: '1052', file: 'minimal/1052.webp', title: 'Menara batu di pantai hitam', credit: 'Annie Spratt' },
  { id: '1055', file: 'minimal/1055.webp', title: 'Pantai sepi di bawah awan', credit: 'Neil Thomas' },
  { id: '1056', file: 'minimal/1056.webp', title: 'Langit berawan yang luas', credit: 'Susanne Feldt' },
  { id: '1064', file: 'minimal/1064.webp', title: 'Perbukitan di atas lautan awan', credit: 'Olivier Miche' },
  { id: '1068', file: 'minimal/1068.webp', title: 'Meja biru minimalis', credit: 'Padurariu Alexandru' },
  { id: '1073', file: 'minimal/1073.webp', title: 'Dinding halaman buku', credit: 'Patrick Tomasso' },
  { id: '1076', file: 'minimal/1076.webp', title: 'Sudut gedung geometris', credit: 'Samuel Zeller' },
  { id: '1079', file: 'minimal/1079.webp', title: 'Cincin cahaya di malam hari', credit: 'Kamesh Vedula' },
  { id: '1082', file: 'minimal/1082.webp', title: 'Tangan bermain piano', credit: 'Lukas Budimaier' },
]

export const themes: Theme[] = [
  {
    id: 'alam',
    name: 'Alam',
    description: 'Foto alam dari Unsplash',
    photos: alamPhotos,
  },
  {
    id: 'anime',
    name: 'Anime 4K',
    description: 'Ilustrasi anime scenery dari Wallhaven',
    photos: animePhotos,
  },
  {
    id: 'ghibli',
    name: 'Ghibli',
    description: 'Suasana Studio Ghibli dari Wallhaven',
    photos: ghibliPhotos,
  },
  {
    id: 'frieren',
    name: 'Frieren',
    description: 'Perjalanan Frieren dari Wallhaven',
    photos: frierenPhotos,
  },
  {
    id: 'kota',
    name: 'Kota Malam',
    description: 'Arsitektur dan jalanan kota',
    photos: kotaPhotos,
  },
  {
    id: 'antariksa',
    name: 'Antariksa',
    description: 'Nebula, galaksi, dan misi luar angkasa NASA',
    photos: antariksaPhotos,
  },
  {
    id: 'minimal',
    name: 'Minimal',
    description: 'Komposisi sepi dan tekstur tenang',
    photos: minimalPhotos,
  },
]

export function themeById(id: ThemeId): Theme {
  return themes.find((t) => t.id === id) ?? themes[0]
}

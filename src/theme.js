// Barve, pisave in razmiki na enem mestu, da imajo vsi zasloni enak videz.

export const colors = {
  background: '#F5F6FA', // ozadje zaslonov
  card: '#FFFFFF', // kartice, vnosna polja, spodnja vrstica
  border: '#E3E6EF', // ločilne črte in robovi kartic
  borderStrong: '#8A91A3', // rob vnosnih polj in gumbov: kontrast 3 : 1 za delo na soncu (WCAG 1.4.11)
  text: '#161827',
  muted: '#687083', // manj pomembno besedilo

  primary: '#4338CA', // indigo: gumbi, izbran zavihek
  primarySoft: '#E8E7FB', // svetlo ozadje izbranega
  primaryDark: '#3730A3', // besedilo na svetlem indigo ozadju
  onPrimary: '#FFFFFF',

  danger: '#B42318',

  // Oznake stanja računa: besedilo in ozadje
  open: '#8A5A00',
  openBg: '#FBEFD9',
  overdue: '#B42318',
  overdueBg: '#FDE6E4',
  paid: '#067647',
  paidBg: '#DCF5E7',
};

// Na Androidu fontWeight ne izbere debeline lastne pisave,
// zato ima vsaka debelina svoje ime (naložijo se v App.js).
export const fonts = {
  regular: 'PlusJakartaSans_400Regular',
  medium: 'PlusJakartaSans_500Medium',
  semibold: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  extrabold: 'PlusJakartaSans_800ExtraBold',
};

export const spacing = 16; // osnovni razmik in rob zaslona
export const radius = 14; // zaobljenost kartic in polj

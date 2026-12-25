export interface Quote {
  /** Teks Indonesia (dipakai untuk semua locale kecuali Inggris). */
  text: string
  textEn: string
  author: string
}

export const quotes: Quote[] = [
  {
    text: '“Lakukan sedikit lebih banyak dari hal yang ingin kamu lakukan setiap hari, sampai idemu menjadi nyata.”',
    textEn: '“Do a little more of what you want to do every day, until your idea becomes what’s real.”',
    author: 'David Lee Roth',
  },
  {
    text: '“Rahasia untuk maju adalah memulai.”',
    textEn: '“The secret of getting ahead is getting started.”',
    author: 'Mark Twain',
  },
  {
    text: '“Hasil nyata lebih baik daripada kata-kata indah.”',
    textEn: '“Well done is better than well said.”',
    author: 'Benjamin Franklin',
  },
  {
    text: '“Semua terasa mustahil sampai akhirnya selesai.”',
    textEn: '“It always seems impossible until it’s done.”',
    author: 'Nelson Mandela',
  },
  {
    text: '“Fokus adalah memutuskan hal-hal yang tidak akan kamu lakukan.”',
    textEn: '“Focus is a matter of deciding what things you’re not going to do.”',
    author: 'John Carmack',
  },
  {
    text: '“Perbuatan kecil yang selesai lebih baik daripada rencana besar yang hanya tertulis.”',
    textEn: '“Small deeds done are better than great deeds planned.”',
    author: 'Peter Marshall',
  },
  {
    text: '“Cara untuk memulai adalah berhenti berbicara dan mulai bertindak.”',
    textEn: '“The way to get started is to quit talking and begin doing.”',
    author: 'Walt Disney',
  },
]

export function quoteOfDay(date = new Date(), locale = 'id'): Quote {
  const startOfDay = new Date(date.getFullYear(), date.getMonth(), date.getDate())
  const days = Math.floor(startOfDay.getTime() / 86_400_000)
  const index = ((days % quotes.length) + quotes.length) % quotes.length
  const quote = quotes[index]
  return locale === 'en' ? { text: quote.textEn, textEn: quote.textEn, author: quote.author } : quote
}

const emojiJsonByBrand: Record<string, string> = {
  apple: 'emoji-apple-image.json',
  google: 'emoji-google-image.json',
  twitter: 'emoji-twitter-image.json',
  joypixels: 'emoji-joypixels-image.json',
  blob: 'emoji-blob-image.json'
}

const emojiImageByBrand: Record<string, Record<string, unknown>> = {}

function loadBrand(brand: string): Record<string, unknown> {
  if (emojiImageByBrand[brand]) return emojiImageByBrand[brand]
  emojiImageByBrand[brand] = {}
  return emojiImageByBrand[brand]
}

loadBrand('apple')

export { loadBrand, emojiJsonByBrand as brands }

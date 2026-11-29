// English values for database, Hebrew labels for display
export const TYPES = ['Wine', 'Whisky', 'Vodka', 'Rum', 'Gin', 'Tequila', 'Brandy', 'Other'];
export const TYPE_LABELS = {
  'Wine': 'יין',
  'Whisky': 'וויסקי',
  'Vodka': 'וודקה',
  'Rum': 'רום',
  'Gin': "ג'ין",
  'Tequila': 'טקילה',
  'Brandy': 'ברנדי',
  'Other': 'אחר'
};

export const WINE_TYPES = ['Red', 'White', 'Rosé', 'Orange', 'Sparkling', 'Dessert', 'Fortified'];
export const WINE_TYPE_LABELS = {
  'Red': 'אדום',
  'White': 'לבן',
  'Rosé': 'רוזה',
  'Orange': 'כתום',
  'Sparkling': 'מבעבע',
  'Dessert': 'קינוח',
  'Fortified': 'מחוזק'
};

export const COUNTRIES = [
  'France', 'Italy', 'Spain', 'Portugal', 'Germany', 'Austria', 'Greece', 'Hungary',
  'USA', 'Canada', 'Mexico',
  'Argentina', 'Chile', 'Brazil', 'Uruguay', 'Peru',
  'Australia', 'New Zealand',
  'South Africa', 'Seychelles', 'Morocco', 'Tunisia', 'Algeria',
  'Israel', 'Lebanon', 'Turkey', 'Georgia', 'Armenia',
  'Scotland', 'Ireland', 'England', 'Wales',
  'Japan', 'China', 'India', 'Taiwan', 'Thailand',
  'Russia', 'Ukraine', 'Poland', 'Czech Republic', 'Slovakia', 'Slovenia', 'Croatia', 'Serbia', 'Romania', 'Bulgaria', 'Moldova', 'Bosnia and Herzegovina', 'Estonia',
  'Switzerland', 'Belgium', 'Netherlands', 'Luxembourg',
  'Cyprus', 'Malta',
  'Cuba', 'Jamaica', 'Barbados', 'Dominican Republic', 'Puerto Rico',
  'Venezuela', 'Colombia', 'Panama',
  'Philippines', 'Indonesia',
  'Other'
];

export const COUNTRY_LABELS = {
  'France': 'צרפת', 'Italy': 'איטליה', 'Spain': 'ספרד', 'Portugal': 'פורטוגל', 'Germany': 'גרמניה',
  'Austria': 'אוסטריה', 'Greece': 'יוון', 'Hungary': 'הונגריה',
  'USA': 'ארה"ב', 'Canada': 'קנדה', 'Mexico': 'מקסיקו',
  'Argentina': 'ארגנטינה', 'Chile': 'צ׳ילה', 'Brazil': 'ברזיל', 'Uruguay': 'אורוגוואי', 'Peru': 'פרו',
  'Australia': 'אוסטרליה', 'New Zealand': 'ניו זילנד',
  'South Africa': 'דרום אפריקה', 'Seychelles': 'איי סיישל', 'Morocco': 'מרוקו', 'Tunisia': 'טוניסיה', 'Algeria': 'אלג׳יריה',
  'Israel': 'ישראל', 'Lebanon': 'לבנון', 'Turkey': 'טורקיה', 'Georgia': 'גאורגיה', 'Armenia': 'ארמניה',
  'Scotland': 'סקוטלנד', 'Ireland': 'אירלנד', 'England': 'אנגליה', 'Wales': 'וויילס',
  'Japan': 'יפן', 'China': 'סין', 'India': 'הודו', 'Taiwan': 'טייוואן', 'Thailand': 'תאילנד',
  'Russia': 'רוסיה', 'Ukraine': 'אוקראינה', 'Poland': 'פולין', 'Czech Republic': 'צ׳כיה',
  'Slovakia': 'סלובקיה', 'Slovenia': 'סלובניה', 'Croatia': 'קרואטיה', 'Serbia': 'סרביה',
  'Romania': 'רומניה', 'Bulgaria': 'בולגריה', 'Moldova': 'מולדובה',
  'Bosnia and Herzegovina': 'בוסניה והרצגובינה', 'Estonia': 'אסטוניה',
  'Switzerland': 'שוויץ', 'Belgium': 'בלגיה', 'Netherlands': 'הולנד', 'Luxembourg': 'לוקסמבורג',
  'Cyprus': 'קפריסין', 'Malta': 'מלטה',
  'Cuba': 'קובה', 'Jamaica': 'ג׳מייקה', 'Barbados': 'ברבדוס', 'Dominican Republic': 'הרפובליקה הדומיניקנית', 'Puerto Rico': 'פוארטו ריקו',
  'Venezuela': 'וונצואלה', 'Colombia': 'קולומביה', 'Panama': 'פנמה',
  'Philippines': 'פיליפינים', 'Indonesia': 'אינדונזיה',
  'Other': 'אחר'
};

// Helper function to get Hebrew label
export const getLabel = (value, labels) => labels[value] || value;

// Default filter state
export const USER_FILTER_OPTIONS = [
  { id: 'favorite', field: 'fav', value: 'true', label: 'מועדפים' },
  { id: 'interested', field: 'interested', value: 'true', label: 'מעניין — לקנייה הבאה' },
];

export const DEFAULT_FILTERS = {
  search: '',
  type: '',
  country: '',
  wineType: '',
  fav: '',
  purchased: '',
  reviewed: '',
  interested: '',
  sortBy: 'createdAt',
  order: 'desc',
};

// Items per page
export const ITEMS_PER_PAGE = 12;

// Image compression utility
export const compressImage = (file, maxWidth = 800, quality = 0.7) => {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        if (width > maxWidth) {
          height = (height * maxWidth) / width;
          width = maxWidth;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = e.target.result;
    };
    reader.readAsDataURL(file);
  });
};

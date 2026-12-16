const key = 'food-catalog-v2';
export const loadCatalog = () => localStorage.getItem(key);
export const storeCatalog = (text: string) => localStorage.setItem(key, text);

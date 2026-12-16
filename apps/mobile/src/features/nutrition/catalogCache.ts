import { File, Paths } from 'expo-file-system';

const cache = () => new File(Paths.cache, 'food-catalog-v2.json');
export const loadCatalog = () => cache().exists ? cache().textSync() : null;
export const storeCatalog = (text: string) => cache().write(text);

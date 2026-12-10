import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

/**
 * Sets the browser tab title while the screen is focused and restores the previous one after
 * (expo-router's single-page web output does not derive titles from screen options).
 */
export function useDocumentTitle(title: string): void {
  useFocusEffect(
    useCallback(() => {
      const previous = document.title;
      document.title = title;
      return () => {
        document.title = previous;
      };
    }, [title]),
  );
}

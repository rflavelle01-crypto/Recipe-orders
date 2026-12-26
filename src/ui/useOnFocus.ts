import { useIsFocused } from 'expo-router';
import { useEffect, useRef } from 'react';

/** Runs `fn` each time the screen comes into view (and when it first shows). */
export function useOnFocus(fn: () => void) {
  const focused = useIsFocused();
  const latest = useRef(fn);
  useEffect(() => {
    latest.current = fn;
  });
  useEffect(() => {
    if (focused) latest.current();
  }, [focused]);
}

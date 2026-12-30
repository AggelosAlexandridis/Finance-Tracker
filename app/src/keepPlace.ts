import { useCallback, useLayoutEffect, useRef, type RefObject } from 'react';
import type { YearMonth } from './types';

type Place = { at: 'top' | 'bottom' } | { at: 'card'; index: number; top: number };

const maxScroll = () => document.documentElement.scrollHeight - window.innerHeight;

const cardsIn = (grid: HTMLElement) => [...grid.querySelectorAll('.month-main > .card')];

function currentPlace(grid: HTMLElement, bar: HTMLElement): Place {
  if (window.scrollY <= 1) return { at: 'top' };
  if (window.scrollY >= maxScroll() - 2) return { at: 'bottom' };

  const middle = (bar.getBoundingClientRect().bottom + window.innerHeight) / 2;
  const tops = cardsIn(grid).map((card) => card.getBoundingClientRect().top);
  const index = Math.max(0, tops.findLastIndex((top) => top <= middle));
  return { at: 'card', index, top: tops[index] };
}

export function useKeepPlace(grid: RefObject<HTMLElement | null>, bar: RefObject<HTMLElement | null>, yearMonth: YearMonth) {
  const place = useRef<Place | null>(null);
  const cutShortAt = useRef<number | null>(null);

  useLayoutEffect(() => {
    const wanted = place.current;
    if (!wanted || !grid.current) return;

    let target = 0;
    if (wanted.at === 'bottom') target = maxScroll();
    else if (wanted.at === 'card') target = window.scrollY + cardsIn(grid.current)[wanted.index].getBoundingClientRect().top - wanted.top;

    window.scrollTo({ top: target, behavior: 'instant' });
    const cutShort = wanted.at === 'bottom' ? maxScroll() <= 1 : Math.abs(window.scrollY - target) > 2;
    cutShortAt.current = cutShort ? window.scrollY : null;
  }, [grid, yearMonth]);

  return useCallback(() => {
    if (!grid.current || !bar.current) return;
    if (place.current && cutShortAt.current != null && Math.abs(window.scrollY - cutShortAt.current) <= 1) return;
    place.current = currentPlace(grid.current, bar.current);
  }, [grid, bar]);
}

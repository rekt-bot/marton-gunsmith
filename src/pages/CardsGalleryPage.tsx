import React from 'react';
import type { CardData } from '../types';
import { MartonCard } from '../components/Card';
import { withBase } from '../lib/icons';

export function CardsGalleryPage() {
  const [items, setItems] = React.useState<CardData[]>([]);

  React.useEffect(() => {
    document.title = 'Cards Gallery | Marathon Database';
    fetch(withBase('/api/cards-gallery.json')!)
      .then((r) => r.json())
      .then((d) => setItems(d.items ?? []))
      .catch(() => { });
  }, []);

  return (
    <div className="flex flex-wrap items-start justify-center gap-4 p-4">
      {items.map((card, idx) => (
        <MartonCard key={`${card.name}-${idx}`} card={card} className="w-90" />
      ))}
    </div>
  );
}

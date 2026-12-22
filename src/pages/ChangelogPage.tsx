import React from 'react';

export function ChangelogPage() {
  React.useEffect(() => {
    document.title = 'Changelog | Marathon Database';
  }, []);

  return (
    <article className="flex flex-col gap-4 [&_h2]:mt-6 [&_ul]:list-disc [&_ul]:pl-5">
      <h1 className="font-serif text-4xl font-normal">CHANGELOG</h1>
      <div className="max-w-2xl">
        <h2 className="text-xl font-semibold">2026-12-20</h2>
        <ul className="mt-2 space-y-1.5 text-fg-soft">
          <li>
            Added live <strong>PvP Time-To-Kill (TTK)</strong> analytics to all 98 weapons &amp; unique
            variants across every Marathon Runner shield configuration (Unshielded 120 HP, Base/White 140 HP,
            Enhanced/Protector V1 &amp; Reinforced V1 160 EHP, Deluxe/Protector V2 180 HP, Superior/Protector
            V3 &amp; Prestige Spectre/Reinforced V2 200 EHP).
          </li>
          <li>
            Added interactive <strong>Shield Breakpoints</strong> &amp; <strong>Range Falloff TTK Curves</strong>,
            dynamic mod/situational build TTK deltas, burst delays, multi-stage charge fire modes, and
            headshot/bodyshot forgiveness ratios.
          </li>
          <li>Archived all 1,771 Marathon items, weapon models, sprites, and fonts for 100% local curation.</li>
        </ul>

        <h2 className="text-xl font-semibold">2026-12-14</h2>
        <ul className="mt-2 text-fg-soft">
          <li>Release 🎉</li>
        </ul>
      </div>
    </article>
  );
}

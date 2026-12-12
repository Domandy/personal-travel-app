import type { TripColorDef } from "../../shared/palette";
import { SCENES, type Scene } from "../../shared/scenes";

/** Flat landscape illustrations, drawn on a 200×130 box and cropped to fit. */
export function TripScene({ scene, colors, className = "", label }: { scene: Scene; colors: TripColorDef; className?: string; label?: string }) {
  const a11y = label ? { role: "img", "aria-label": label } : { "aria-hidden": true };
  return (
    <svg viewBox="0 0 200 130" preserveAspectRatio="xMidYMid slice" className={`block h-full w-full ${className}`} {...a11y}>
      <rect width="200" height="130" fill={colors.sky} />
      <Landscape scene={scene} p={colors} />
    </svg>
  );
}

export const sceneLabel = (scene: Scene) => SCENES[scene];

const tri = (x: number, y: number, h: number, k: number) => `M${x} ${y} l${Math.round(h * k)} -${h} l${Math.round(h * k)} ${h}z`;

function Landscape({ scene, p }: { scene: Scene; p: TripColorDef }) {
  switch (scene) {
    case "mountains":
      return (
        <>
          <circle cx="48" cy="32" r="14" fill={p.sun} />
          <path d="M0 96 L46 48 L76 76 L118 28 L168 80 L200 60 V130 H0Z" fill={p.far} />
          <path d="M118 28 L106 42 L114 40 L120 46 L126 40 L131 42Z M46 48 L38 56 L45 55 L50 60 L54 56Z" fill="#fff" />
          <path d="M0 108 C50 96 130 104 200 94 V130 H0Z" fill={p.near} />
          <path d="M14 114 l7-20 7 20z M170 110 l7-22 7 22z M186 112 l5-14 5 14z" fill={p.deep} />
        </>
      );
    case "tropics":
      return (
        <>
          <circle cx="150" cy="34" r="18" fill={p.sun} />
          <rect y="84" width="200" height="46" fill={p.far} />
          <path d="M20 96h40M120 92h50M90 120h40" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".8" />
          <path d="M0 112 C30 102 60 104 84 112 L84 130 H0Z" fill={p.near} />
          <path d="M36 108 C38 90 42 76 48 66" stroke={p.deep} strokeWidth="4" fill="none" strokeLinecap="round" />
          <path d="M48 66 q-16-6-26 4 M48 66 q14-10 26-2 M48 66 q-6-14-18-14 M48 66 q8-14 20-12" stroke={p.deep} strokeWidth="5" fill="none" strokeLinecap="round" />
        </>
      );
    case "coast":
      return (
        <>
          <circle cx="46" cy="30" r="14" fill={p.sun} />
          <rect y="78" width="200" height="52" fill="#fff" opacity=".7" />
          <path d="M10 92 q10-5 20 0 t20 0 M40 108 q10-5 20 0 t20 0 M4 120 q10-5 20 0 t20 0" stroke={p.near} strokeWidth="3" fill="none" strokeLinecap="round" />
          <path d="M96 130 L104 82 Q110 66 132 64 L200 58 V130Z" fill={p.deep} />
          <path d="M104 82 Q110 66 132 64 L200 58 V70 L136 74 Q118 76 112 88Z" fill={p.near} />
          <rect x="150" y="34" width="10" height="28" fill="#fff" />
          <rect x="150" y="42" width="10" height="5" fill={p.sun} />
          <path d="M148 34 h14 l-3-6 h-8z" fill={p.deep} />
          <path d="M84 116 l10 -14 l8 28 h-24z" fill={p.deep} />
        </>
      );
    case "city": {
      const blocks: [number, number, number][] = [[8, 22, 50], [32, 18, 70], [52, 26, 44], [80, 16, 84], [98, 28, 58], [128, 20, 74], [150, 30, 48], [182, 18, 62]];
      return (
        <>
          <circle cx="160" cy="30" r="14" fill={p.sun} />
          {blocks.map(([x, w, h]) => (
            <g key={x}>
              <rect x={x} y={106 - h} width={w} height={h} rx="2" fill={x % 3 ? p.far : p.near} />
              {Array.from({ length: Math.floor((h - 14) / 12) + 1 }, (_, i) => (
                <rect key={i} x={x + 5} y={106 - h + 8 + i * 12} width={Math.max(w - 10, 4)} height="4" rx="1" fill="#fff" opacity=".7" />
              ))}
            </g>
          ))}
          <rect y="104" width="200" height="26" fill={p.deep} />
        </>
      );
    }
    case "lakes":
      return (
        <>
          <circle cx="100" cy="40" r="16" fill={p.sun} />
          <path d="M0 70 C30 54 60 56 90 66 C120 52 160 50 200 64 V76 H0Z" fill={p.far} />
          <path d="M0 76 C40 68 70 70 100 74 S170 68 200 72 V78 H0Z" fill={p.near} />
          <rect y="77" width="200" height="53" fill="#fff" opacity=".8" />
          <ellipse cx="100" cy="90" rx="22" ry="3" fill={p.sun} opacity=".9" />
          <ellipse cx="100" cy="98" rx="14" ry="2.5" fill={p.sun} opacity=".7" />
          <ellipse cx="100" cy="105" rx="8" ry="2" fill={p.sun} opacity=".5" />
          <path d="M150 112 h50 v4 h-50z M156 116 v10 M170 116 v10 M184 116 v10" stroke={p.deep} strokeWidth="3" fill={p.deep} />
          <path d="M0 122 C20 116 40 118 60 126 V130 H0Z" fill={p.near} />
        </>
      );
    case "countryside":
      return (
        <>
          <circle cx="40" cy="30" r="14" fill={p.sun} />
          <path d="M0 82 C40 62 90 70 120 78 S180 66 200 72 V130 H0Z" fill={p.far} />
          <path d="M0 104 C60 86 120 96 200 90 V130 H0Z" fill={p.near} />
          <path d="M110 100 C130 98 160 96 200 98 M100 110 C130 106 170 106 200 108" stroke={p.deep} strokeWidth="3" fill="none" opacity=".6" />
          <circle cx="150" cy="74" r="9" fill={p.deep} />
          <rect x="149" y="80" width="2.5" height="8" fill={p.deep} />
          <circle cx="168" cy="72" r="7" fill={p.deep} />
        </>
      );
    case "forest":
      return (
        <>
          <circle cx="150" cy="30" r="14" fill={p.sun} />
          <path d="M0 76 C40 60 80 66 110 70 S170 58 200 64 V130 H0Z" fill={p.far} />
          <path d={[[10, 74, 26], [30, 70, 30], [52, 74, 24], [140, 70, 28], [160, 66, 32], [182, 72, 24]].map(([x, y, h]) => tri(x, y, h, 0.35)).join(" ")} fill={p.near} />
          <path d="M0 104 C50 94 120 100 200 94 V130 H0Z" fill={p.near} />
          <path d={[[4, 112, 34], [24, 116, 40], [48, 110, 30], [124, 112, 36], [146, 116, 42], [170, 110, 32], [186, 114, 38]].map(([x, y, h]) => tri(x, y, h, 0.32)).join(" ")} fill={p.deep} />
          <circle cx="84" cy="104" r="11" fill={p.deep} />
          <circle cx="100" cy="100" r="13" fill={p.deep} />
          <rect y="118" width="200" height="12" fill={p.deep} />
        </>
      );
    case "snow":
      return (
        <>
          <path d="M0 70 C40 56 80 60 110 66 S170 54 200 60 V130 H0Z" fill="#fff" opacity=".7" />
          <path d="M0 92 C50 76 110 84 200 76 V130 H0Z" fill="#fff" />
          <path d="M0 92 C50 76 110 84 200 76" stroke={p.far} strokeWidth="2" fill="none" />
          {[[20, 96, 30], [38, 100, 24], [150, 90, 34], [170, 94, 26]].map(([x, y, h]) => {
            const w = h * 0.36;
            return (
              <g key={x}>
                <path d={`M${x} ${y} l${w} -${h} l${w} ${h}z`} fill={p.deep} />
                <path d={`M${x + w * 0.45} ${y - h * 0.62} l${w * 0.55} -${h * 0.38} l${w * 0.55} ${h * 0.38}z`} fill="#fff" />
              </g>
            );
          })}
          <rect x="88" y="94" width="30" height="20" fill={p.near} />
          <path d="M82 96 L103 80 L124 96Z" fill="#fff" />
          <path d="M84 96 L103 82 L122 96" stroke={p.deep} strokeWidth="2" fill="none" />
          <rect x="99" y="102" width="8" height="12" fill={p.deep} />
          <rect x="91" y="98" width="6" height="6" fill={p.sun} />
          <path d="M0 118 C60 110 140 116 200 110 V130 H0Z" fill="#fff" />
          {[[20, 20], [50, 40], [80, 14], [120, 30], [150, 18], [180, 40], [64, 62], [136, 50], [30, 58], [170, 64]].map(([cx, cy]) => (
            <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="2.2" fill="#fff" />
          ))}
        </>
      );
    case "desert":
      return (
        <>
          <circle cx="150" cy="34" r="20" fill={p.sun} />
          <path d="M52 102 Q58 74 86 72 L118 72 Q138 74 146 102Z" fill={p.deep} />
          <path d="M78 80 v14 M100 78 v16 M124 80 v14" stroke={p.near} strokeWidth="3" strokeLinecap="round" opacity=".6" />
          <path d="M0 94 C40 88 90 92 140 94 S186 88 200 90 V130 H0Z" fill={p.far} />
          <path d="M0 114 C60 104 120 112 200 106 V130 H0Z" fill={p.near} />
          <path d="M172 112 v-24 M172 98 q-8 0-8-8 M172 94 q7 0 7-7" stroke={p.deep} strokeWidth="5" fill="none" strokeLinecap="round" />
        </>
      );
  }
}

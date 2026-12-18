import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

// Dvobarvne ikone: svetlo polnilo (fill) in obris (outline) v isti barvi.
// Risba je v mreži 24 × 24, velikost določi `size`.
const ICONS = {
  invoices: {
    fill: <Path d="M6 3h9l3 3v15H6z" />,
    outline: (
      <>
        <Path d="M6 3h9l3 3v15H6z" />
        <Path d="M9 10h6M9 14h6M9 18h3" />
      </>
    ),
  },
  customers: {
    fill: (
      <>
        <Circle cx="9" cy="8" r="3.2" />
        <Path d="M3.5 20c.6-3.4 2.8-5.2 5.5-5.2s4.9 1.8 5.5 5.2z" />
      </>
    ),
    outline: (
      <>
        <Circle cx="9" cy="8" r="3.2" />
        <Path d="M3.5 20c.6-3.4 2.8-5.2 5.5-5.2s4.9 1.8 5.5 5.2" />
        <Circle cx="17" cy="9" r="2.5" />
        <Path d="M16 14.6c2.4 0 4 1.5 4.5 4.4" />
      </>
    ),
  },
  stats: {
    fill: (
      <>
        <Rect x="5.5" y="11" width="3" height="6" rx="1" />
        <Rect x="10.5" y="6" width="3" height="11" rx="1" />
        <Rect x="15.5" y="8.5" width="3" height="8.5" rx="1" />
      </>
    ),
    outline: <Path d="M4 20h16M7 16v-4M12 16V7M17 16v-7" />,
  },
  calendar: {
    fill: <Rect x="3.5" y="5" width="17" height="15" rx="2.5" />,
    outline: (
      <>
        <Rect x="3.5" y="5" width="17" height="15" rx="2.5" />
        <Path d="M8 3v4M16 3v4M3.5 10h17M8 14h2M14 14h2M8 17h2" />
      </>
    ),
  },
  search: {
    fill: <Circle cx="11" cy="11" r="6.5" />,
    outline: (
      <>
        <Circle cx="11" cy="11" r="6.5" />
        <Path d="M16 16l4.5 4.5" />
      </>
    ),
  },
  settings: {
    fill: <Circle cx="12" cy="12" r="5" />,
    outline: (
      <>
        <Circle cx="12" cy="12" r="3" />
        <Path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" />
      </>
    ),
  },
};

export function Icon({ name, color, size = 24, active = false }) {
  const icon = ICONS[name];
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {/* Izbrana ikona ima močnejše polnilo. */}
      <G fill={color} opacity={active ? 0.28 : 0.14}>
        {icon.fill}
      </G>
      <G fill="none" stroke={color} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round">
        {icon.outline}
      </G>
    </Svg>
  );
}

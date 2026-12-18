import Svg, { Circle, Path } from 'react-native-svg'

/** Solid versions of the tab icons, shown on the open tab (lucide has outline icons only). */
const solid = (draw) =>
  function SolidIcon({ size = 20, color }) {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24">
        {draw(color)}
      </Svg>
    )
  }

export const HomeSolid = solid((color) => (
  <Path
    fill={color}
    d="M11.3 2.6a1 1 0 0 1 1.4 0l8.5 7.6c.5.4.8 1 .8 1.6V20a2 2 0 0 1-2 2h-4.5v-6.5a1 1 0 0 0-1-1h-3a1 1 0 0 0-1 1V22H5a2 2 0 0 1-2-2v-8.2c0-.6.3-1.2.8-1.6z"
  />
))

export const PackageSolid = solid((color) => (
  <>
    <Path fill={color} d="M12 2.2 3.6 6.8 12 11.4l8.4-4.6z" />
    <Path fill={color} d="M2.8 8.3v8.6c0 .7.4 1.3 1 1.7l7.4 4.1v-9.9z" />
    <Path fill={color} d="M21.2 8.3l-8.4 4.5v9.9l7.4-4.1c.6-.4 1-1 1-1.7z" />
  </>
))

export const ClipboardSolid = solid((color) => (
  <>
    <Path
      fill={color}
      fillRule="evenodd"
      d="M6 4h1.8v1a2.2 2.2 0 0 0 2.2 2.2h4A2.2 2.2 0 0 0 16.2 5V4H18a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8 11h8v1.8H8zM8 15.2h5.5V17H8z"
    />
    <Path fill={color} d="M10 1.8h4a1 1 0 0 1 1 1V5a1 1 0 0 1-1 1h-4a1 1 0 0 1-1-1V2.8a1 1 0 0 1 1-1z" />
  </>
))

export const InboxSolid = solid((color) => (
  <>
    <Path fill={color} d="M2 13h5.4l2 3h5.2l2-3H22v5a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z" />
    <Path
      fill="none"
      stroke={color}
      strokeWidth={2}
      strokeLinejoin="round"
      d="M2.8 12.2 5.3 6a2 2 0 0 1 1.8-1.2h9.8A2 2 0 0 1 18.7 6l2.5 6.2"
    />
  </>
))

export const UserSolid = solid((color) => (
  <>
    <Circle cx="12" cy="7.8" r="4.6" fill={color} />
    <Path fill={color} d="M3.8 20.6c0-4.3 3.7-7.2 8.2-7.2s8.2 2.9 8.2 7.2a1.4 1.4 0 0 1-1.4 1.4H5.2a1.4 1.4 0 0 1-1.4-1.4z" />
  </>
))

export const WarehouseSolid = solid((color) => (
  <>
    <Path fill={color} d="M12.4 2.2a1 1 0 0 0-.8 0l-8.6 3.7A1.6 1.6 0 0 0 2 7.4V21a1 1 0 0 0 1 1h2.5V11.5a1.5 1.5 0 0 1 1.5-1.5h10a1.5 1.5 0 0 1 1.5 1.5V22H21a1 1 0 0 0 1-1V7.4c0-.6-.4-1.2-1-1.5z" />
    <Path fill={color} d="M7.5 12h9v2.5h-9zM7.5 16h9v2.5h-9zM7.5 20h9v2h-9z" />
  </>
))

export const GridSolid = solid((color) => (
  <>
    <Path fill={color} d="M3 5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM13 5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2zM3 15a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM13 15a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2z" />
  </>
))

// Replimat plugin types. Keep this file next to your plugin and start the plugin with
//   // @ts-check
//   /** @type {import('./replimat').Plugin} */
// for autocomplete and checking in VS Code and other editors.

export type Vec3 = [number, number, number];
/** [x, y] */
export type Point = number[];
/** A closed 2D outline: [x, y] points, counter-clockwise. */
export type Outline = Point[];

export interface Bounds { min: Vec3; max: Vec3; size: Vec3; center: Vec3; }

export interface Solid {
  /** Exact boolean (Manifold). Returns a new solid; this one is unchanged. */
  subtract(...others: (Solid | Solid[])[]): Solid;
  union(...others: (Solid | Solid[])[]): Solid;
  intersect(...others: (Solid | Solid[])[]): Solid;
  hull(): Solid;
  /** Transforms change this solid in place and return it; clone() first to keep the original. */
  translate(x: number | Vec3, y?: number, z?: number): Solid;
  rotateX(deg: number): Solid;
  rotateY(deg: number): Solid;
  rotateZ(deg: number): Solid;
  scale(sx: number, sy?: number, sz?: number): Solid;
  mirror(axis: 'x' | 'y' | 'z'): Solid;
  clone(): Solid;
  /** Appends the other solids' triangles without merging (the slicer merges overlaps). */
  add(...others: (Solid | Solid[])[]): Solid;
  bounds(): Bounds;
  readonly triangles: number;
}

export type IsoSize = 'M2' | 'M2.5' | 'M3' | 'M4' | 'M5' | 'M6' | 'M8' | 'M10' | 'M12';
export interface Iso {
  size: IsoSize; d: number; pitch: number; af: number; headH: number; nutH: number;
  capHeadD: number; capHeadH: number; socketAF: number; washerOD: number; washerID: number; washerT: number;
}
interface At { x?: number; y?: number; }
interface ThreadOpts { size?: IsoSize; d?: number; pitch?: number; hand?: 'right' | 'left'; depth?: number; angle?: number; }

export interface MeshBuilder {
  wall(loop: Outline, z0: number, z1: number, o?: { inward?: boolean }): void;
  cap(outline: Outline, holes: Outline[] | null, z: number, up: boolean): void;
  tri(a: Vec3, b: Vec3, c: Vec3): void;
  quad(a: Vec3, b: Vec3, c: Vec3, d: Vec3): void;
  solid(): Solid;
}

export interface Kit {
  /** Angular segments for the current preview / export quality. */
  readonly segments: number;
  iso(size: IsoSize): Iso;
  // 2D outlines — sizes are diameters
  circle(d: number, o?: At & { segments?: number }): Outline;
  rect(w: number, h: number, o?: At & { radius?: number }): Outline;
  polygon(sides: number, d: number, o?: At & { rotate?: number }): Outline;
  hexagon(acrossFlats: number, o?: At & { rotate?: number }): Outline;
  slot(w: number, l: number, o?: At): Outline;
  polar(radius: (t: number) => number, o?: { segments?: number }): Outline;
  gear(o?: { teeth?: number; module?: number; pressureAngle?: number; backlash?: number }): Outline;
  move2(o: Outline, dx: number, dy: number): Outline;
  rotate2(o: Outline, deg: number): Outline;
  // solids
  extrude(outline: Outline, o?: { height?: number; z?: number; holes?: Outline[]; twist?: number; scaleTop?: number; steps?: number }): Solid;
  revolve(profile: Point[], o?: { segments?: number }): Solid;
  cylinder(o?: { d?: number; d2?: number; h?: number; z?: number; segments?: number }): Solid;
  prism(sides: number, d: number, h: number, o?: { z?: number; rotate?: number }): Solid;
  box(w: number, d: number, h: number, o?: { center?: boolean; radius?: number }): Solid;
  tube(o?: { od?: number; id?: number; h?: number }): Solid;
  sphere(o?: { d?: number; segments?: number }): Solid;
  bolt(o?: ThreadOpts & { length?: number; head?: 'hex' | 'dome' | 'cylinder' | 'flat'; headAF?: number; headD?: number; headH?: number; tipChamfer?: number }): Solid;
  nut(o?: ThreadOpts & { clearance?: number; af?: number; h?: number; round?: boolean }): Solid;
  threadedRod(o?: ThreadOpts & { length?: number; tipChamfer?: number }): Solid;
  washer(o?: { size?: IsoSize; od?: number; id?: number; t?: number }): Solid;
  // booleans (exact, Manifold)
  union(...solids: (Solid | Solid[])[]): Solid;
  difference(a: Solid, ...cutters: (Solid | Solid[])[]): Solid;
  intersection(...solids: (Solid | Solid[])[]): Solid;
  hull(...solids: (Solid | Solid[])[]): Solid;
  mesh(): MeshBuilder;
  /** The printer fit set in the Plugins tab: the gap (mm) parts need to slide together. */
  readonly fit: number;
  /** Grow (+) or shrink (−) an outline; returns the largest resulting piece. */
  offset(outline: Outline, d: number, o?: { join?: 'round' | 'miter' | 'square'; segments?: number }): Outline;
  /** Raised lettering in the built-in font; size is the capital-letter height. */
  text(str: string, o?: TextOpts & { height?: number; z?: number }): Solid;
  /** Width of the widest line of text(str, o). */
  textWidth(str: string, o?: TextOpts): number;
}
export interface TextOpts {
  size?: number; spacing?: number; lineHeight?: number;
  align?: 'center' | 'left' | 'right'; valign?: 'center' | 'top' | 'bottom' | 'baseline';
}

export type Params = Record<string, any>;
export type Glyph = 'odia' | 'wid' | 'hexAF' | 'headH' | 'blen' | 'lines' | 'kdepth' | 'angle' | 'clear' | 'chs' | 'pitch' | 'dia' | 'len' | 'thick' | 'depth' | 'ruler';
export interface ParamSpec {
  key?: string;
  type?: 'number' | 'choice' | 'bool' | 'text';
  /** 'fit' starts a number at the printer fit (Plugins tab). */
  default?: number | string | boolean | string[];
  label?: string;
  min?: number; max?: number; step?: number; unit?: string;
  /** A built-in glyph or an inline <svg viewBox="0 0 24 24">. */
  icon?: Glyph | string;
  group?: string;
  help?: string;
  options?: (string | ChoiceOption)[];
  /** Show the control only when this returns true. */
  when?: (p: Params) => boolean;
}
export interface ChoiceOption { value: string; label?: string; icon?: string; }
/** The default decides the control: a number, on/off, a text box ('fit' = the printer fit), or a choice list. */
export type ParamsDecl = Record<string, number | boolean | string | (string | ChoiceOption)[] | ParamSpec> | (ParamSpec & { key: string })[];

export interface Ctx { mode: string; tier: string; segments: number; }
export type Part = Solid | { solid: Solid; at?: Vec3; name?: string };
export type Parts = Solid | Record<string, Part | Part[] | null | false | undefined> | Part[];
export type View = 'front' | 'top' | 'right';

export interface Plugin {
  /** Unique id, e.g. "you.cable-clip". Defaults to "local." + the name. */
  id?: string;
  name: string;
  version?: string;
  description?: string;
  author?: string;
  /** Inline <svg viewBox="0 0 24 24">. */
  icon?: string;
  /** Groups the plugin in the list, e.g. 'Brackets & mounts'. */
  category?: string;
  /** Plugin API version this was written for. */
  api?: number;
  params?: ParamsDecl;
  build?(p: Params, kit: Kit, ctx: Ctx): Parts;
  /** Fix values before building. */
  guard?(p: Params, kit: Kit): Params | void;
  summary?(p: Params): string;
  modes?: { value: string; label: string; icon?: string }[];
  /** Blueprint hints: only in these views, or false for never. */
  dims?: Record<string, View | View[] | false>;
  /** @deprecated first-version name for build */
  parts?(p: Params, kit: Kit, ctx: Ctx): Parts;
  /** @deprecated dimensions are found automatically now */
  blueprint?(p: Params, v: any, view: View, kit: Kit, ctx: Ctx): void;
}

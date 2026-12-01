import type { DisplayProps } from '../types.js';
export declare function TextEntry({ node, value }: DisplayProps): import("react").JSX.Element;
export declare function TextareaEntry({ node, value }: DisplayProps): import("react").JSX.Element;
/** Shows the option LABEL (not the raw value), as a badge */
export declare function SelectEntry({ node, value }: DisplayProps): import("react").JSX.Element;
export declare function DatetimeEntry({ node, value }: DisplayProps): import("react").JSX.Element;
/** The server pre-resolved valueLabel — never show a raw id */
export declare function RelationEntry({ node, value }: DisplayProps): import("react").JSX.Element;
export declare function BooleanEntry({ node, value }: DisplayProps): import("react").JSX.Element;
/** One badge per selected option, showing labels */
export declare function OptionListEntry({ node, value }: DisplayProps): import("react").JSX.Element;
/** Hidden fields never display */
export declare function HiddenEntry(_props: DisplayProps): null;
export declare function FileEntry({ node, value }: DisplayProps): import("react").JSX.Element;

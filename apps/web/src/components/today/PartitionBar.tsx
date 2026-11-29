// Adapted from the React source supplied by the user. Context/segment composition retained;
// local CSS replaces cn/cva/Tailwind. Flex ratios share the space remaining after gaps.
import { Children, createContext, isValidElement, useContext, type CSSProperties, type HTMLAttributes, type ReactNode } from "react";
import "./partition-bar.css";
type Size = "sm" | "md" | "lg";
type Variant = "default" | "secondary" | "destructive" | "outline" | "muted" | "position";
const PartitionContext = createContext<{total:number;size:Size}|null>(null);
const amount = (value:unknown) => typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0;
export default function PartitionBar({children,className="",gap=1,size="md",style,...props}:HTMLAttributes<HTMLUListElement>&{gap?:number;size?:Size}) {
 const total=Children.toArray(children).reduce<number>((sum,child)=>sum+(isValidElement<{num?:number}>(child)?amount(child.props.num):0),0);
 return <PartitionContext.Provider value={{total,size}}><ul {...props} className={`partition-bar partition-bar--${size} ${className}`} style={{gap:`${amount(gap)*4}px`,...style}}>{children}</ul></PartitionContext.Provider>;
}
export function PartitionBarSegment({children,num=0,variant="default",alignment="center",className="",style,...props}:HTMLAttributes<HTMLLIElement>&{num?:number;variant?:Variant;alignment?:"left"|"center"|"right"}) {
 const context=useContext(PartitionContext);if(!context)throw new Error("PartitionBarSegment must be used within PartitionBar");
 return <li {...props} className={`partition-bar-segment partition-bar--${variant} ${className}`} style={{flex:context.total?`${amount(num)} 1 0px`:"0 1 0px",...style}}><div className="partition-bar-line" aria-hidden="true"/>{children&&<div className="partition-bar-caption" data-alignment={alignment}>{children}</div>}</li>;
}
export function PartitionBarSegmentTitle({children,className="",...props}:HTMLAttributes<HTMLDivElement>&{children:ReactNode}) {return <div {...props} className={`partition-bar-title ${className}`}>{children}</div>}
export function PartitionBarSegmentValue({children,className="",...props}:HTMLAttributes<HTMLDivElement>&{children:ReactNode}) {return <div {...props} className={`partition-bar-value ${className}`}>{children}</div>}

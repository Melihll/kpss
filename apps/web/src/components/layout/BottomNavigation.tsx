import { NavLink } from "react-router-dom";
import { Icon, type IconName } from "../Icon";
import { PRODUCT_NAVIGATION } from "./TopNavigation";
import "./bottom-navigation.css";
/** RECREATED from the public arunachalam Bottom Nav visual reference.
 * Same product routes; the existing full menu/account access stays in TopNavigation. */
export function BottomNavigation({hidden=false}:{hidden?:boolean}) {
 const icons:IconName[]=["home","calendar","target","book","chart"];
 return <nav className="v5-bottom-nav" aria-label="Alt gezinme" hidden={hidden}>{PRODUCT_NAVIGATION.map((item,index)=><NavLink key={item.to} to={item.to} end={item.end} aria-label={item.label} title={item.label}><Icon name={icons[index]!} size={20}/><span>{item.label}</span></NavLink>)}</nav>;
}

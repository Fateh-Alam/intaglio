"use client";
import {useSyncExternalStore} from "react";
import {SiteHeader} from "../components/brand/SiteChrome";
import {Shelf} from "../editor/after/Shelf";
import {editionId} from "../lib/editions";
import "./recipes.css";

const subscribe = () => () => {};
function currentEdition(){
  const id=new URLSearchParams(location.search).get("id");
  return editionId(id)?id:null;
}
export default function Recipes() {
  const selected=useSyncExternalStore<string|null|undefined>(subscribe,currentEdition,()=>undefined);
  return <div className="ui-root edge-public min-h-screen">
    <SiteHeader current="/recipes" />
    <main className="sg-exchange">
      <header><div><h1>Recipe Shelf</h1><p>Turn a box or compare the look on Firebird. Download a recipe to keep it, or publish your own spin.</p></div>
        <a href="/editor?sample=1&press=1">Make a box ↗</a></header>
      {selected!==undefined && <Shelf id={selected??undefined}/>}
      <a href="/presets">Browse Silvergrain’s original recipes →</a>
    </main>
  </div>;
}

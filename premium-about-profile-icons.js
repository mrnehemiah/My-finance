(function(){
  "use strict";
  const paths={
    "✦":"M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3Z",
    "✧":"M12 3l1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3Z",
    "♡":"M20.8 8.8c0 5-8.8 11-8.8 11s-8.8-6-8.8-11a4.8 4.8 0 0 1 8.8-2.5 4.8 4.8 0 0 1 8.8 2.5Z",
    "☷":"M5 5h14M5 10h14M5 15h14M5 20h14",
    "♧":"M12 21v-8m0 0c-6 0-8-4-6-7 2-3 6-1 6 2 0-3 4-5 6-2 2 3 0 7-6 7Z",
    "⚙":"M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0-5v2m0 14v2m9-9h-2M5 12H3m15.36-6.36-1.42 1.42M7.06 16.94l-1.42 1.42m12.72 0-1.42-1.42M7.06 7.06 5.64 5.64",
    "✉":"M3 5h18v14H3z M3 6l9 7 9-7",
    "⚑":"M5 21V4m0 1c6-4 8 4 14 0v10c-6 4-8-4-14 0",
    "⚽":"M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm-3-16 3 3 4-1m3 7-4-1-2 4m-8-1 1-4-3-3m9-2 2 4-3 3-4-1-1-4",
    "🎮":"M6 8h12a4 4 0 0 1 3.8 5l-1 4a2 2 0 0 1-3.3 1l-2.5-2H9l-2.5 2a2 2 0 0 1-3.3-1l-1-4A4 4 0 0 1 6 8Zm1 3v4m-2-2h4m7-1h.01m2 2h.01",
    "♫":"M9 18V5l11-2v13M9 18a3 3 0 1 1-3-3c1.7 0 3 1.3 3 3Zm11-2a3 3 0 1 1-3-3c1.7 0 3 1.3 3 3Z",
    "☎":"M6 3h4l2 5-3 2a15 15 0 0 0 5 5l2-3 5 2v4c0 1-1 2-2 2C10 20 4 14 4 5c0-1 1-2 2-2Z",
    "↗":"M7 17 17 7M8 7h9v9",
    "↘":"M7 7l10 10M8 17h9V8",
    "⇄":"M4 8h15l-3-3m4 11H5l3 3",
    "←":"M19 12H5m7-7-7 7 7 7",
    "▤":"M5 4h14v16H5zM8 8h8M8 12h8M8 16h5",
    "◈":"M12 3 3 9l9 6 9-6-9-6Zm-9 12 9 6 9-6",
    "◎":"M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-5a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z"
  };
  const selectors=[".about-section-icon",".about-feature>span",".developer-section-icon",".developer-interest-grid article>span",".developer-contact-button>span",".developer-skills b"];
  function render(root){
    root.querySelectorAll(selectors.join(",")).forEach(node=>{
      const key=node.textContent.trim(),d=paths[key];
      if(!d||node.querySelector("svg"))return;
      const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
      svg.setAttribute("class","mf-page-icon");svg.setAttribute("viewBox","0 0 24 24");
      svg.setAttribute("aria-hidden","true");svg.setAttribute("focusable","false");
      const path=document.createElementNS("http://www.w3.org/2000/svg","path");
      path.setAttribute("d",d);svg.appendChild(path);node.replaceChildren(svg);
    });
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>render(document),{once:true});else render(document);
})();
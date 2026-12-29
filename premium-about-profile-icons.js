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
    "▦":"M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
    "◈":"M12 3 3 9l9 6 9-6-9-6Zm-9 12 9 6 9-6",
    "◎":"M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-5a5 5 0 1 0 0-10 5 5 0 0 0 0 10",

    "⬡":"M12 2 21 7v10l-9 5-9-5V7l9-5Z",
    "§":"M16 5c-1-2-7-2-8 1-2 5 8 3 8 8 0 4-7 6-9 2m5-14-2 16",
    "ⓘ":"M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 9v5m0-9h.01",
    "▥":"M4 20V9h4v11m4 0V4h4v16m4 0v-7h4v7",
    "◷":"M12 3v9l6 3m3-3a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
    "▧":"M4 4h16v16H4zM8 16l3-4 2 2 3-5",
    "◉":"M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-6a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z",
    "⊞":"M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
    "▣":"M3 3h18v18H3zM8 8h8v8H8z",
    "⊙":"M12 2v4m0 12v4m10-10h-4M6 12H2m17.1-7.1-2.8 2.8M7.7 16.3l-2.8 2.8m14.2 0-2.8-2.8M7.7 7.7 4.9 4.9",
    "♙":"M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 9a7 7 0 0 1 14 0H5Z",
    "?":"M9 9a3 3 0 1 1 5.5 1.7c-1 1.2-2.5 1.5-2.5 3.3m0 3h.01",
    "⌁":"M3 12c3-8 6 8 9 0s6 8 9 0",
    "⌘":"M9 9V5a2 2 0 1 0-2 2h10a2 2 0 1 0-2-2v14a2 2 0 1 0 2-2H7a2 2 0 1 0 2 2V9Z",
    "文":"M4 5h16M12 3v3m-6 0c1 5 5 9 10 11m4-11c-1 5-5 9-10 11m-2 3 4-8 4 8m-7-3h6",
    "⌨":"M3 6h18v12H3zM6 9h.01M9 9h.01M12 9h.01M15 9h.01M18 9h.01M6 12h.01M9 12h.01M12 12h.01M15 12h.01M7 15h10"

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
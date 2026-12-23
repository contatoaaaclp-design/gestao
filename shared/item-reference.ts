export function itemReference(value:string,origin:string){
 if(!value.trim())return{linkedBoardId:"",linkedItemId:""};
 let url:URL;try{url=new URL(value,origin);}catch{throw Error("Cole o link interno do item do evento.");}
 if(![new URL(origin).hostname,"farol.aaaclp.com","gestao.aaaclp.com"].includes(url.hostname))throw Error("Use um link de item do Farol.");
 const boardId=url.searchParams.get("board")??"",itemId=url.searchParams.get("item")??"";if(!/^[\w-]{1,180}$/.test(boardId)||!/^[\w-]{1,180}$/.test(itemId))throw Error("O link precisa identificar quadro e item.");
 return{linkedBoardId:boardId,linkedItemId:itemId};
}

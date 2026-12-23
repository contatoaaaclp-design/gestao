import{useEffect,useRef,useState}from"react";
import{act}from"./ui";
export function LocalQr({payload,label}:{payload:string;label:string}){
 const[url,setUrl]=useState("");useEffect(()=>{let active=true;act(async()=>{const q=await import("qrcode"),value=await q.toDataURL(payload,{width:256,margin:2,errorCorrectionLevel:"M"});if(active)setUrl(value);});return()=>{active=false;};},[payload]);
 return<div>{url&&<><img src={url} width={256} height={256} alt={"QR de "+label}/><a download="credencial.png" href={url}>Baixar QR</a></>}<label>Código para leitura manual<input readOnly value={payload} onFocus={e=>e.target.select()}/></label></div>;
}
export function CameraQr({onCode}:{onCode:(code:string)=>void}){
 const[active,setActive]=useState(false),[error,setError]=useState("");const video=useRef<HTMLVideoElement>(null),callback=useRef(onCode);callback.current=onCode;
 useEffect(()=>{if(!active)return;let cancelled=false,stream:MediaStream|undefined,timer:ReturnType<typeof setInterval>|undefined;
  act(async()=>{try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:"environment"},audio:false});if(cancelled){stream.getTracks().forEach(t=>t.stop());return;}const element=video.current!;element.srcObject=stream;await element.play();const{default:decode}=await import("jsqr"),canvas=document.createElement("canvas"),context=canvas.getContext("2d",{willReadFrequently:true})!;if(cancelled)return;timer=setInterval(()=>{if(!element.videoWidth||cancelled)return;canvas.width=element.videoWidth;canvas.height=element.videoHeight;context.drawImage(element,0,0);const image=context.getImageData(0,0,canvas.width,canvas.height),code=decode(image.data,image.width,image.height);if(code){cancelled=true;callback.current(code.data);setActive(false);}},250);}catch{setError("Não foi possível abrir a câmera. Autorize o acesso ou use o código manual.");setActive(false);}});
  return()=>{cancelled=true;if(timer)clearInterval(timer);stream?.getTracks().forEach(track=>track.stop());};
 },[active]);
 return<div><button type="button" onClick={()=>{setError("");setActive(!active);}}>{active?"Fechar câmera":"Ler QR com a câmera"}</button>{active&&<video ref={video} playsInline muted aria-label="Câmera para leitura do QR" style={{maxWidth:"100%",width:360}}/>}{error&&<p role="alert">{error}</p>}</div>;
}

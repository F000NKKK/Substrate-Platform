/** Bounded, ordered work over an immutable snapshot. On failure stop assigning
 * new items, but drain in-flight tasks before the caller releases any snapshot.
 * Promise.all on rejecting tasks alone would let them outlive their overlays. */
export async function parallelMap<T,U>(items:readonly T[],limit:number,run:(item:T,index:number)=>Promise<U>):Promise<U[]> {
  const results:U[]=[];
  let next=0,failed=false,error:unknown;
  const worker=async()=>{
    while(!failed&&next<items.length){
      const index=next++;
      try{results[index]=await run(items[index],index);}
      catch(reason){if(!failed){failed=true;error=reason;}}
    }
  };
  await Promise.all(Array.from({length:Math.min(limit,items.length)},worker));
  if(failed)throw error;
  return results;
}

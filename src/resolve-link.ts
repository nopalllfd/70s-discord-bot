export async function resolveLink(input: string, passcode?: string): Promise<string> {
  const key=process.env.ZAPI_API_KEY?.trim();
  if(!key) throw Error('ZAPI_API_KEY belum diisi.');
  let target: URL;
  try { target=new URL(input); } catch { throw Error('URL tidak valid.'); }
  if(!['http:','https:'].includes(target.protocol)) throw Error('Gunakan URL HTTP atau HTTPS.');
  const endpoint=new URL('https://api.zapi.ink/v1/bypass-tools:safelinku/resolve');
  endpoint.searchParams.set('url',target.href);
  if(passcode) endpoint.searchParams.set('passcode',passcode);
  endpoint.searchParams.set('preGoDelay','');
  const response=await fetch(endpoint,{headers:{'x-api-key':key},signal:AbortSignal.timeout(90000)});
  const body=await response.json() as {data?:{finalUrl?:string};message?:string;error?:string};
  if(!response.ok || !body.data?.finalUrl) throw Error(body.message||body.error||'Tautan gagal diproses.');
  return body.data.finalUrl;
}

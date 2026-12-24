// Well-spread random numbers. Two dimensions of a Sobol sequence are shuffled and scrambled again for every use,
// after Burley, "Practical Hash-based Owen Scrambling" (2020).
const reverse=x=>{
 x=x>>>16|x<<16
 x=(x&0x00ff00ff)<<8|(x&0xff00ff00)>>>8
 x=(x&0x0f0f0f0f)<<4|(x&0xf0f0f0f0)>>>4
 x=(x&0x33333333)<<2|(x&0xcccccccc)>>>2
 return (x&0x55555555)<<1|(x&0xaaaaaaaa)>>>1
}
const permute=(x,seed)=>{
 x=x+seed|0
 x^=Math.imul(x,0x6c50b47c);x^=Math.imul(x,0xb82f1e52);x^=Math.imul(x,0xc7afe638);x^=Math.imul(x,0x8d22f6e6)
 return x
}
const scramble=(x,seed)=>reverse(permute(reverse(x),seed))
export const mix=(a,b)=>{let h=Math.imul(a^0x9e3779b9,0x85ebca6b)^b;h=Math.imul(h^h>>>15,0x2c1b3c6d);h=Math.imul(h^h>>>12,0x297a2d39);return h^h>>>15}
// The second dimension of the Sobol sequence, with its bits in reverse order: a product with Pascal's triangle.
const pascal=x=>{x^=x>>>16;x^=(x&0xff00ff00)>>>8;x^=(x&0xf0f0f0f0)>>>4;x^=(x&0xcccccccc)>>>2;return x^(x&0xaaaaaaaa)>>>1}
const scale=1/4294967296
export function makeSampler(){
 let seed=0,index=0,dimension=0
 const pair=new Float64Array(2)
 return {pair,
  start(pixel,sample,salt){seed=mix(pixel,salt);index=sample;dimension=0},
  // Fill `pair` with the next two numbers in [0,1).
  next(){
   const key=mix(seed,dimension++),i=scramble(index,key)
   // Reversing the bits twice does nothing, so only one reversal per number is left.
   pair[0]=(reverse(permute(i,mix(key,1)))>>>0)*scale
   pair[1]=(reverse(permute(pascal(i),mix(key,2)))>>>0)*scale
  }}
}

// One random source for everything that moves or draws, so that a test can repeat a moment exactly.
let s=(Math.random()*2147483646|0)+1;
export function seed(n){s=(Math.abs(Math.floor(n))%2147483646)+1;}
export function rand(){s=s*48271%2147483647;return(s-1)/2147483646;}

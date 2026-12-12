// F477. Same maths as slideU, mirrored. e = eased progress 0..1.
(function(g){
function slideDown(x,A,B,e,h){x.drawImage(A,0,e*h);x.drawImage(B,0,-(1-e)*h);}
const api={slideDown};g.EdSlideDown=api;if(typeof module!=='undefined')module.exports=api;
})(typeof self!=='undefined'?self:this);

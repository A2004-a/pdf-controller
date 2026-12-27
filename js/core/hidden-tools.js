/* Hidden tools (runs immediately before Home renders). Remove an ID to show it again. */
(function(){
  ['sign','reqsign','verify','certsign'].forEach(function(id){
    var tab=document.getElementById('tab-'+id), panel=document.getElementById(id);
    if(tab) tab.remove();
    if(panel){ panel.classList.remove('active'); panel.style.display='none'; }
  });
})();

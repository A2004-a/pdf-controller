/* Boot Splash Controller */
(function(){function done(){var b=document.getElementById('boot');if(!b)return;b.classList.add('gone');setTimeout(function(){b.remove();},300);}window.__bootDone=done;window.addEventListener('load',function(){setTimeout(done,60);});setTimeout(done,12000);})();

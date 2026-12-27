/* One icon per tool, drawn on a 24 grid with one line weight. Static markup only, never built from user data.
   class f = soft fill, s = solid, k = drawn in the tile color on top of a solid shape.
   Conversions: a badge at the top left is the format you start from, at the bottom right the format you get. */
(function(){
  var page='<path class="f" d="M7 3h7l5 5v11a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M14 3v5h5"/>',
      pageTL='<path class="f" d="M5.500 2h6l4.500 4.500V15a2 2 0 0 1-2 2H5.500a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z"/><path d="M11.500 2v4.500H16"/>',
      pageBR='<path class="f" d="M10 7h6l4.500 4.500V20a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2z"/><path d="M16 7v4.500h4.500"/>';
  var G={W:'M2.500 3.700l1.500 5 2-4.400 2 4.400 1.500-5',P:'M4.200 9.200V3.200h2.200a1.900 1.900 0 0 1 0 3.800H4.200',X:'M3.700 3.200l4.600 5.800M8.300 3.200L3.700 9',T:'M3.200 3.400h5.600M6 3.400V9',A:'M3.200 9L6 3l2.800 6M4.200 7.100h3.600',M:'M3 9V3.500l3 3.400 3-3.400V9',
    code:'M4.500 3.900L2.400 6.100l2.100 2.200M7.500 3.900l2.100 2.200-2.100 2.200',img:'M2.500 9.200l2.300-3 1.700 1.900 1.200-1.300 1.800 2.400M8.200 3.700v.01',bars:'M3.200 9V6.600M6 9V3.200M8.800 9V5',one:'M4.700 4.300L6.300 3v6.200',
    x:'M4 4l4 4M8 4L4 8',out:'M4 8.200L8.200 4M5 3.900h3.300v3.300',ok:'M3.500 6.200l1.800 1.900 3.300-3.900'};
  function badge(x,y,g,round){return '<rect class="b" x="'+x+'" y="'+y+'" width="12" height="12" rx="'+(round?6:3.2)+'"/><path class="k" transform="translate('+x+' '+y+')" d="'+G[g]+'"/>';}
  function to(g,round){return pageTL+badge(11,11,g,round);}
  function from(g){return pageBR+badge(1,1,g);}
  var corners='<path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3"/>';
  var I={
    doc:page+'<path d="M8.500 12.500h7M8.500 16.500h5"/>',
    /* convert */
    pdf2word:to('W'),word2pdf:from('W'),ppt2pdf:from('P'),xls2pdf:from('X'),pdfa:to('A'),pdfstd:to('ok',1),png2pdf:from('img'),pdf2png:to('img'),txt2pdf:from('T'),html2pdf:from('code'),'extract-text':to('T'),pdf2office:to('bars'),
    scan:'<path class="f" d="M5 7.500h2.500L9 5h6l1.500 2.500H19a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9.500a2 2 0 0 1 2-2z"/><circle cx="12" cy="13" r="3.300"/>',
    'extract-images':'<path d="M7 3.500h11.500a2 2 0 0 1 2 2V15"/><rect class="f" x="3" y="7" width="14" height="13.500" rx="2"/><path d="M3.500 18l4-4.500 3 3 2-2 4 4"/><circle class="s" cx="12.500" cy="11" r="1.300"/>',
    /* organize */
    merge:'<rect class="f" x="3" y="2.500" width="6.500" height="7" rx="1.300"/><rect class="f" x="14.500" y="2.500" width="6.500" height="7" rx="1.300"/><path d="M6.250 9.500c0 3 5.750 2 5.750 5M17.750 9.500c0 3-5.750 2-5.750 5"/><rect class="s" x="8.300" y="14.500" width="7.400" height="7.500" rx="1.500"/>',
    split:'<rect class="s" x="8.300" y="2" width="7.400" height="7.500" rx="1.500"/><path d="M12 9.500c0 3-5.750 2-5.750 5M12 9.500c0 3 5.750 2 5.750 5"/><rect class="f" x="3" y="14.500" width="6.500" height="7" rx="1.300"/><rect class="f" x="14.500" y="14.500" width="6.500" height="7" rx="1.300"/>',
    rmpages:to('x',1),expages:to('out',1),
    organize:'<rect class="s" x="3" y="10" width="7.500" height="11" rx="1.500"/><rect class="f" x="13.500" y="10" width="7.500" height="11" rx="1.500"/><path d="M6.750 6.500c1.500-3.700 9-3.700 10.500 0M17.800 3v3.700h-3.700"/>',
    rotate:'<path d="M20 12a8 8 0 1 1-2.600-5.900M20.500 2.800v4.700h-4.700"/><path class="s" d="M9.500 8h3.200l2.300 2.300v4.700a1 1 0 0 1-1 1H9.500a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/>',
    nup:'<rect x="3.500" y="3" width="17" height="18" rx="2.200"/><rect class="s" x="6.500" y="6" width="4.300" height="4.800" rx=".8"/><rect class="s" x="13.200" y="6" width="4.300" height="4.800" rx=".8"/><rect class="s" x="6.500" y="13.200" width="4.300" height="4.800" rx=".8"/><rect class="s" x="13.200" y="13.200" width="4.300" height="4.800" rx=".8"/>',
    resize:'<path d="M9 3H5a2 2 0 0 0-2 2v2.500M21 15v4a2 2 0 0 1-2 2h-3"/><rect class="s" x="3" y="12.500" width="8.500" height="8.500" rx="1.800"/><path d="M13 11l7.500-7.500M14.500 3H21v6.500"/>',
    /* optimize */
    compress:'<path d="M12 2.500V8M9 5.500l3 3 3-3M12 21.500V16M9 18.500l3-3 3 3"/><rect class="s" x="3.500" y="10.500" width="17" height="3" rx="1.500"/>',
    repair:'<path class="f" d="M14.700 6.300a1 1 0 0 0 0 1.400l1.600 1.600a1 1 0 0 0 1.400 0l3.770-3.770a6 6 0 0 1-7.940 7.940l-6.910 6.910a2.120 2.120 0 0 1-3-3l6.910-6.910a6 6 0 0 1 7.940-7.940l-3.760 3.760z"/>',
    prodprep:'<path d="M7 8V3h10v5"/><path class="f" d="M7 17H5a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect class="b0" x="7" y="13.500" width="10" height="7.500" rx="1"/><circle class="s" cx="17.500" cy="11" r="1"/>',
    ocr:corners+'<path d="M8 16.500L12 7l4 9.500M9.400 13.300h5.200"/>',
    /* edit */
    bgov:'<path class="s" d="M12 2.800l9 4.700-9 4.700-9-4.700z"/><path d="M3 12l9 4.700 9-4.700M3 16.500l9 4.700 9-4.700"/>',
    stamp:'<path class="f" d="M12 3a3 3 0 0 1 3 3c0 1.900-1.300 2.800-1.300 5.500H18a2 2 0 0 1 2 2V16H4v-2.500a2 2 0 0 1 2-2h4.300C10.300 8.800 9 7.900 9 6a3 3 0 0 1 3-3z"/><path d="M4.500 20.500h15"/>',
    bookmarks:'<path class="f" d="M8 3h8a2 2 0 0 1 2 2v16l-6-4.300L6 21V5a2 2 0 0 1 2-2z"/><path d="M9.500 8h5"/>',
    crop:'<path d="M6.500 2v13.500a2 2 0 0 0 2 2H22M2 6.500h13.500a2 2 0 0 1 2 2V22"/><rect class="s" x="9.300" y="9.300" width="5.400" height="5.400" rx=".8" opacity=".35"/>',
    watermark:page+'<path class="s" d="M12 9.800c1.900 2.300 2.900 3.700 2.900 5.100a2.900 2.900 0 0 1-5.800 0c0-1.400 1-2.800 2.900-5.100z"/>',
    pagenum:to('one'),
    hf:'<rect class="f" x="4" y="2.800" width="16" height="18.400" rx="2.200"/><rect class="s" x="7" y="5.700" width="10" height="2.600" rx="1"/><rect class="s" x="7" y="15.700" width="10" height="2.600" rx="1"/>',
    editpdf:'<path class="f" d="M12.500 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-6"/><path class="b0" d="M9 15l.8-3.600 8.300-8.300a1.900 1.900 0 0 1 2.800 2.800l-8.300 8.300z"/>',
    annotate:'<path class="f" d="M8.500 13.500L16 3.800l5 4-7.700 9.500-4.300.700z"/><path d="M8.500 13.500l4.800 3.800M9 18l-2.500-.5 2-2"/><path class="s2" d="M3 21.200h13"/>',
    forms:'<rect class="f" x="2.500" y="7" width="19" height="10" rx="2.200"/><path d="M7 10v4"/><path class="s2" d="M10.500 12h3"/><path d="M6 3.500h6M6 20.500h9"/>',
    fillform:'<rect class="f" x="4" y="4" width="16" height="17.500" rx="2.200"/><rect class="s" x="8.500" y="2" width="7" height="4" rx="1.200"/><path d="M8 13.500l2.800 2.800 5.400-6"/>',
    metadata:'<path class="f" d="M11.200 3H5a2 2 0 0 0-2 2v6.200a2 2 0 0 0 .6 1.400l7.900 7.900a2 2 0 0 0 2.800 0l6.200-6.200a2 2 0 0 0 0-2.800l-7.900-7.900a2 2 0 0 0-1.400-.6z"/><circle class="s" cx="8" cy="8" r="1.600"/>',
    attach:'<path d="M20.500 11.500l-8.700 8.700a5.400 5.400 0 0 1-7.600-7.600l9-9a3.600 3.600 0 0 1 5.100 5.100l-9 9a1.800 1.800 0 0 1-2.500-2.500l8.200-8.200"/>',
    pjs:'<path d="M8.500 3H8a2.500 2.500 0 0 0-2.500 2.500V9A2.500 2.500 0 0 1 3 12a2.500 2.500 0 0 1 2.500 3v3.500A2.500 2.500 0 0 0 8 21h.5M15.500 3h.5a2.500 2.500 0 0 1 2.500 2.500V9a2.500 2.500 0 0 0 2.500 3 2.500 2.500 0 0 0-2.500 3v3.500A2.500 2.500 0 0 1 16 21h-.5"/><circle class="s" cx="9" cy="12" r="1.200"/><circle class="s" cx="12" cy="12" r="1.200"/><circle class="s" cx="15" cy="12" r="1.200"/>',
    /* security */
    redact:'<rect x="3.500" y="3" width="17" height="18" rx="2.200"/><rect class="s" x="6.300" y="6" width="11.400" height="4.600" rx="1"/><rect class="s" x="6.300" y="12.300" width="6.500" height="4.600" rx="1"/><path d="M15.500 14.600h1.800"/>',
    protect:'<path d="M7.500 10.500V8a4.500 4.500 0 0 1 9 0v2.500"/><rect class="s" x="4.500" y="10.500" width="15" height="10.500" rx="2.500"/><path class="k" d="M12 14.300v2.900"/>',
    unlock:'<path d="M12.500 10.500V7.500a4.250 4.250 0 0 1 8.500 0V9"/><rect class="f" x="2.500" y="10.500" width="14.500" height="10.500" rx="2.500"/><path d="M9.750 14.300v2.900"/>',
    clean:'<path d="M20.500 3.500L13 11"/><path class="f" d="M9.800 8.700l5.500 5.500a1.500 1.500 0 0 1 .2 1.900L12 21.300C8 20.500 3.500 16 2.700 12l5.200-3.500a1.500 1.500 0 0 1 1.900.2z"/><path d="M6.500 16.200l2.300-2.300M9.700 19l2-2"/>',
    sign:'<path d="M3 20.500h18"/><path class="f" d="M5 16.500l1-4L16 2.800 20 6.500 9.300 16z"/>',reqsign:'<rect class="f" x="3" y="5" width="18" height="14" rx="2"/><path d="M3.500 7l8.500 6 8.500-6"/>',verify:'<path class="f" d="M12 3l7.500 3v5.500c0 5-3.500 8-7.500 9.500-4-1.500-7.500-4.500-7.500-9.500V6z"/><path d="M8.500 12l2.500 2.500 4.500-5"/>',
    /* workflows */
    workflow:'<rect class="s" x="2.500" y="3" width="7" height="7" rx="1.800"/><rect class="f" x="14.500" y="14.500" width="7" height="7" rx="1.800"/><path d="M12 6.500h4a2 2 0 0 1 2 2v3.200M15.800 9.700l2.200 2.200 2.200-2.200"/><path d="M6 12.500V16a2 2 0 0 0 2 2h3.200M9.300 15.800l2.200 2.200-2.200 2.200"/>',
    mytools:'<path d="M8.500 7.500V5a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2v2.500"/><rect class="f" x="2.500" y="7.500" width="19" height="13" rx="2.200"/><path d="M2.500 13h6.800M14.700 13h6.800"/><rect class="s" x="9.300" y="11" width="5.400" height="4" rx="1"/>',
    /* compare and review */
    measure:'<path class="f" d="M15.600 2.900l5.500 5.500a1.200 1.200 0 0 1 0 1.700l-11 11a1.200 1.200 0 0 1-1.700 0l-5.500-5.500a1.200 1.200 0 0 1 0-1.700l11-11a1.200 1.200 0 0 1 1.700 0z"/><path d="M12 5.800l2.200 2.200M8.900 8.900l3 3M5.800 12l2.200 2.200"/>',
    access:'<circle class="f" cx="12" cy="12" r="9.500"/><circle class="s" cx="12" cy="7" r="1.500"/><path d="M7 10.300l5 .9 5-.9M12 11.200v3.300M9.500 18.300l2.500-3.800 2.500 3.800"/>',
    comments:'<path class="f" d="M5 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-6.500L8 21v-4H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><path d="M7.500 8.500h9M7.500 12.500h5.500"/>',
    compare:'<rect class="f" x="2.500" y="4.500" width="7.500" height="15" rx="1.600"/><rect class="s" x="14" y="4.500" width="7.500" height="15" rx="1.600"/><path d="M12 2.500v19" stroke-dasharray="2 2.600"/>',
    /* intelligence */
    searchidx:'<path d="M3 4.500h12M3 9.500h5.500M3 14.500h4.500M3 19.500h6"/><circle class="f" cx="14.500" cy="13.500" r="4.800"/><path d="M18 17l3.500 3.500"/>',
    pdf2md:to('M'),
    summ:'<path class="s" d="M10.500 3l2.100 5.400L18 10.500l-5.400 2.100L10.500 18l-2.100-5.400L3 10.500l5.400-2.100z"/><path d="M18.500 15.500v6M15.500 18.500h6"/>',
    askpdf:'<path class="f" d="M5 3.500h14a2 2 0 0 1 2 2v9.500a2 2 0 0 1-2 2h-6.500L8 21v-4H5a2 2 0 0 1-2-2V5.500a2 2 0 0 1 2-2z"/><path d="M9.800 8.300a2.250 2.250 0 1 1 3.300 2c-.8.400-1.100.8-1.100 1.500"/><circle class="s" cx="12" cy="14" r="1"/>',
    trans:'<path d="M2.500 5.500h10.500M7.700 3v2.500M10.800 5.500c-.8 3.800-3.600 6.900-7.300 8.300M5 8.500c1.200 2.300 3.200 4 5.800 5"/><path class="s2" d="M12.500 21l4.500-10.500L21.500 21M14 17.700h6"/>'
  };
  window.ToolIcons={has:function(id){return !!I[id];},ids:Object.keys(I),markup:function(id){return I[id]||I.doc;}};
})();

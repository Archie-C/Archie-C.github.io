# Resolve figures, bibliography files and build/ relative to the main .tex file.
$do_cd = 1;
$pdf_mode = 1;
$out_dir = 'build';

# SyncTeX supports jumping between source and PDF in LaTeX Workshop.
$pdflatex = 'pdflatex -synctex=1 -interaction=nonstopmode -halt-on-error -file-line-error %O %S';

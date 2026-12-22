# LaTeX documents

Use a TeX distribution that provides `latexmk` and `pdflatex`, such as
[MacTeX](https://www.tug.org/mactex/) on macOS or
[TeX Live](https://www.tug.org/texlive/) on Linux and Windows. Both commands
must be on your PATH. On macOS, MacTeX exposes them in `/Library/TeX/texbin`;
restart your terminal and editor after installation. No additional npm
dependencies are needed for PDF builds.

From the repository root:

```sh
npm run tex -- latex/example.tex
npm run tex:watch -- latex/example.tex
```

The first command produces `latex/build/example.pdf`. The second rebuilds
when the document or its inputs change; stop it with Ctrl+C. Open the PDF
in your preferred viewer. `latexmk` runs the extra compilation and
bibliography passes needed to resolve references.

Copy `example.tex` to start a document anywhere in the repository, then pass
its path to either command. Quote paths containing spaces. For documents
split across files, pass the main file containing `\documentclass`.
Figures, `\input` files and bibliographies resolve relative to that main
file's directory. The shared configuration is in `../.latexmkrc`.

## VS Code

Install the recommended
[LaTeX Workshop extension](https://marketplace.visualstudio.com/items?itemName=James-Yu.latex-workshop)
and open the repository folder in VS Code. Saving a `.tex` file builds its
PDF. Use **LaTeX Workshop: View LaTeX PDF file** from the Command Palette
to open the preview tab. Source/PDF navigation uses the generated SyncTeX
file. For an included file, add `% !TEX root = relative/path/to/main.tex`
when the extension cannot detect its main document.

The workspace recipe uses the same `latexmk` configuration as the terminal.
The [extension's build documentation](https://github.com/James-Yu/LaTeX-Workshop/wiki/Compile)
describes recipes and root-file detection.

## Publishing a PDF

Generated PDFs and auxiliary files stay in a `build/` directory next to
each main document. These directories are ignored by Git. To publish a PDF
on this GitHub Pages site, copy the finished PDF to a tracked location,
link to it from an HTML page, and commit it alongside the `.tex` source.
For example, copy `latex/build/example.pdf` to `latex/example.pdf`.
GitHub Pages serves committed PDFs; it does not compile LaTeX. The regular
website build remains separate from PDF compilation.

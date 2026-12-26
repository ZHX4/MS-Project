PY = .venv/bin/python
JMT = JMT.jar
all: data results figures docs
setup:
	python3 -m venv .venv && $(PY) -m pip install -r requirements.txt
data:            ## needs the PDFs in data/raw/timetables for the first line
	if ls data/raw/timetables/*.pdf >/dev/null 2>&1; then $(PY) scripts/parse_timetables.py; fi
	$(PY) scripts/check_data.py
	$(PY) scripts/reconstruct_si.py
results:
	$(PY) scripts/run_all.py
jmt:             ## make jmt JMT=path/to/JMT.jar
	$(PY) jmt/run_jmt.py $(JMT)
figures:
	$(PY) scripts/make_figures.py
	$(PY) scripts/make_tables.py
docs:
	cd report && latexmk -pdf -interaction=nonstopmode report.tex
	cd paper && latexmk -pdf -interaction=nonstopmode paper.tex
	cd slides && latexmk -pdf -interaction=nonstopmode slides.tex
test:
	$(PY) -m pytest -q
	cd web && npm test
site:            ## needs Node.js; the built page is in site/index.html
	$(PY) scripts/export_web.py
	cd web && npm ci && npm run build
demo:
	$(PY) -m webbrowser -t "file://$(CURDIR)/site/index.html"
.PHONY: all setup data results jmt figures docs test site demo

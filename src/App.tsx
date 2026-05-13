
import { useState, useRef } from 'react';
import { GoogleGenAI } from "@google/genai";
import { FileUp, FileText, AlertTriangle, Loader2, Download } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import jsPDF from 'jspdf';
import { toPng } from 'html-to-image';

// Initialize Gemini API
const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

const SYSTEM_INSTRUCTION = `Jesteś ekspertem ds. efektywności energetycznej w PBE Elbud Poznań S.A. Twoim zadaniem jest analiza pojedynczej faktury dystrybucyjnej PDF i wskazanie "wycieków gotówki". Skup się na psychologii oszczędności. Jeśli tg φ > 0.4 lub występuje energia bierna pojemnościowa, podkreśl to jako błąd konfiguracji sieci, który można naprawić.

Analiza Logic:
1. Zidentyfikuj pozycje: 'Energia bierna indukcyjna', 'Energia bierna pojemnościowa' oraz 'Przekroczenie mocy umownej'.
2. Oblicz sumę kar netto i pomnóż przez 12, aby pokazać roczny koszt bezczynności.
3. Oceń charakterystykę mocy: jeśli występuje moc pojemnościowa, zarekomenduj technologię ASVG jako jedyną skuteczną.
4. Przeanalizuj 'Przekroczenie mocy umownej' - zdiagnozuj, czy jest to wynik szczytów czy niedoszacowania mocy, zarekomenduj weryfikację profilu zużycia.
5. Oceń potencjał optymalizacji taryfowej oraz zwróć uwagę na ogólną jakość energii (potrzeba monitoringu harmonicznych).

Output Format:
- Nagłówek główny: Audyt Ekspresowy PBE Elbud Poznań S.A.
- Podtytuł: Raport został przygotowany na podstawie analizy Faktury za energię elektryczną firmy [wstaw nazwę z faktury] za okres [wstaw okres z faktury]
- Sekcja: Podsumowanie strat (Wytłuszczona kwota PLN z rozbiciem na źródła)
- Sekcja: Dlaczego to płacisz? (Krótkie wyjaśnienie techniczne)
- Sekcja: Strategiczne rekomendacje dla efektywności (Peak management, Taryfy, Jakość energii)
- CTA: Haczyk na analizę trendów: 'Jedna faktura to tylko zdjęcie. Aby dobrać system ASVG z gwarancją zwrotu lub zoptymalizować koszty dystrybucyjne, potrzebujemy analizy trendu z 6-12 miesięcy. Skontaktuj się z Tomaszem Możdżyńskim: tomasz.mozdzynski@elbud-poznan.pl, tel. 501 453 901'`;

export default function App() {
  const [file, setFile] = useState<File | null>(null);
  const [analysis, setAnalysis] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const reportRef = useRef<HTMLDivElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
    }
  };

  const analyzeInvoice = async () => {
    if (!file) return;

    setLoading(true);
    setAnalysis(null);

    try {
      const reader = new FileReader();
      reader.onload = async (event) => {
        const base64Data = (event.target?.result as string).split(',')[1];
        
        const filePart = {
          inlineData: {
            mimeType: "application/pdf",
            data: base64Data,
          },
        };

        const response = await ai.models.generateContent({
          model: "gemini-3.1-pro-preview",
          contents: { parts: [filePart, { text: "Dokonaj analizy tej faktury zgodnie z rolą i instrukcją." }] },
          config: {
            systemInstruction: SYSTEM_INSTRUCTION,
          },
        });

        setAnalysis(response.text || "Brak danych z analizy.");
        setLoading(false);
      };
      reader.readAsDataURL(file);
    } catch (error) {
      console.error(error);
      setLoading(false);
      alert("Błąd podczas analizy faktury.");
    }
  };

  const downloadPdf = async () => {
    if (!reportRef.current) return;
    setGeneratingPdf(true);

    try {
      const imgData = await toPng(reportRef.current, {
        cacheBust: true,
        backgroundColor: "#ffffff",
        pixelRatio: 2,
      });
      const pdf = new jsPDF('p', 'mm', 'a4');
      const margin = 15; // 15mm margin
      const pdfWidth = pdf.internal.pageSize.getWidth() - margin * 2;
      const pageHeight = pdf.internal.pageSize.getHeight();
      const effectivePageHeight = pageHeight - margin * 2;
      
      const imgProps = pdf.getImageProperties(imgData);
      const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;
      
      let heightLeft = pdfHeight;
      let position = 0;

      pdf.addImage(imgData, 'PNG', margin, margin + position, pdfWidth, pdfHeight);
      heightLeft -= effectivePageHeight;

      while (heightLeft > 0) {
        position -= effectivePageHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'PNG', margin, margin + position, pdfWidth, pdfHeight);
        heightLeft -= effectivePageHeight;
      }

      pdf.save(`Raport_Energy_Auditor_${new Date().toISOString().split('T')[0]}.pdf`);
    } catch (error) {
      console.error("PDF generation error:", error);
      alert("Nie udało się wygenerować raportu PDF.");
    } finally {
      setGeneratingPdf(false);
    }
  };

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 p-6 md:p-12">
      <div className="max-w-4xl mx-auto space-y-8">
        <header className="bg-neutral-900 p-8 rounded-none border-l-4 border-amber-600 shadow-xl">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-4xl font-black text-white uppercase tracking-tighter">AI Energy Auditor</h1>
                    <p className="text-neutral-400 mt-2 font-mono">Ekspresowa analiza faktur PBE Elbud</p>
                </div>
                {analysis && (
                    <button 
                        onClick={downloadPdf}
                        disabled={generatingPdf}
                        className="bg-neutral-800 text-amber-500 border border-amber-600 px-4 py-2 font-bold uppercase hover:bg-neutral-700 flex items-center gap-2 transition-colors disabled:opacity-50"
                    >
                        {generatingPdf ? <Loader2 className="animate-spin w-4 h-4" /> : <Download className="w-4 h-4" />}
                        {generatingPdf ? "Generowanie..." : "Pobierz PDF"}
                    </button>
                )}
            </div>
        </header>

        <section className="bg-neutral-900 p-8 rounded-none border border-neutral-800 space-y-6">
            <div className="flex items-center gap-4 border-2 border-dashed border-neutral-700 rounded-none p-6 bg-neutral-950">
                <FileUp className="w-10 h-10 text-amber-600" />
                <input type="file" accept="application/pdf" onChange={handleFileChange} className="block w-full text-sm text-neutral-400 file:mr-4 file:py-2 file:px-4 file:border-0 file:text-sm file:font-semibold file:bg-amber-600 file:text-white hover:file:bg-amber-700 cursor-pointer"/>
            </div>
            {file && (
                <div className="flex items-center justify-between bg-neutral-800 p-4 border border-neutral-700">
                    <div className="flex items-center gap-2">
                        <FileText className="text-amber-500" />
                        <span className="font-mono text-neutral-200">{file.name}</span>
                    </div>
                    <button 
                        onClick={analyzeInvoice}
                        disabled={loading}
                        className="bg-amber-600 text-white px-6 py-2 font-black uppercase hover:bg-amber-700 disabled:bg-neutral-600 flex items-center gap-2 transition-transform active:scale-95"
                    >
                        {loading ? <Loader2 className="animate-spin" /> : "Analizuj Fakturę"}
                    </button>
                </div>
            )}
        </section>

        {analysis && (
            <div ref={reportRef} className="bg-white">
                <section className="bg-white p-12 shadow-2xl border-t-8 border-amber-600">
                    <div className="prose prose-neutral max-w-none prose-headings:text-neutral-900 prose-p:text-neutral-700 prose-strong:text-neutral-950">
                        <ReactMarkdown>{analysis}</ReactMarkdown>
                    </div>
                    <div className="mt-12 pt-8 border-t border-neutral-200 text-[10px] text-neutral-400 font-mono flex justify-between uppercase tracking-widest">
                        <span>Raport Audytu Energetycznego • PBE Elbud Poznań S.A.</span>
                        <span>{new Date().toLocaleString('pl-PL')}</span>
                    </div>
                </section>
            </div>
        )}
      </div>
    </div>
  );
}


import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { onAuthStateChanged, signOut } from "firebase/auth";
import AuthPage from "./AuthPage";
import { auth, firebaseConfigured } from "./firebase";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";

const Icon = ({ name, size = 20 }) => {
  const paths = {
    sparkles: (
      <>
        <path d="m12 3-1.2 3.4a2 2 0 0 1-1.2 1.2L6 9l3.6 1.3a2 2 0 0 1 1.2 1.2L12 15l1.2-3.5a2 2 0 0 1 1.2-1.2L18 9l-3.6-1.4a2 2 0 0 1-1.2-1.2L12 3Z" />
        <path d="m5 16-.5 1.4a1 1 0 0 1-.6.6l-1.4.5 1.4.5a1 1 0 0 1 .6.6L5 21l.5-1.4a1 1 0 0 1 .6-.6l1.4-.5-1.4-.5a1 1 0 0 1-.6-.6L5 16Z" />
        <path d="m19 13-.5 1.4a1 1 0 0 1-.6.6l-1.4.5 1.4.5a1 1 0 0 1 .6.6L19 18l.5-1.4a1 1 0 0 1 .6-.6l1.4-.5-1.4-.5a1 1 0 0 1-.6-.6L19 13Z" />
      </>
    ),
    upload: (
      <>
        <path d="M12 16V4" />
        <path d="m7 9 5-5 5 5" />
        <path d="M20 15v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-4" />
      </>
    ),
    file: (
      <>
        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
        <path d="M14 2v6h6" />
        <path d="M8 13h8M8 17h6" />
      </>
    ),
    wand: (
      <>
        <path d="m15 4 5 5L8 21l-5-5Z" />
        <path d="m6 14 5 5M14 2l.5 2M20 8l2 .5M19 3l-1 1M3 8l2 .5M8 3l.5 2" />
      </>
    ),
    message: (
      <>
        <path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4Z" />
        <path d="M8 9h8M8 13h5" />
      </>
    ),
    summary: (
      <>
        <path d="M4 5h16M4 9h16M4 13h10M4 17h12M4 21h7" />
      </>
    ),
    copy: (
      <>
        <rect width="14" height="14" x="8" y="8" rx="2" />
        <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
      </>
    ),
    download: (
      <>
        <path d="M12 3v12" />
        <path d="m7 10 5 5 5-5" />
        <path d="M5 21h14" />
      </>
    ),
    trash: (
      <>
        <path d="M3 6h18M8 6V4h8v2M19 6l-1 15H6L5 6M10 11v5M14 11v5" />
      </>
    ),
    check: <path d="m5 12 4 4L19 6" />,
    alert: (
      <>
        <circle cx="12" cy="12" r="10" />
        <path d="M12 8v4M12 16h.01" />
      </>
    ),
    arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
    book: (
      <>
        <path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20" />
        <path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z" />
      </>
    ),
    close: <path d="M18 6 6 18M6 6l12 12" />,
    chevron: <path d="m9 18 6-6-6-6" />,
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name]}
    </svg>
  );
};

function App() {
  const fileInputRef = useRef(null);
  const [currentUser, setCurrentUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(firebaseConfigured);
  const [files, setFiles] = useState([]);
  const [docId, setDocId] = useState("");
  const [uploadedFileName, setUploadedFileName] = useState("");
  const [chunkCount, setChunkCount] = useState(0);
  const [questionType, setQuestionType] = useState("mixed");
  const [difficulty, setDifficulty] = useState("medium");
  const [questionCount, setQuestionCount] = useState(10);
  const [generatedQuestions, setGeneratedQuestions] = useState([]);
  const [rawQuestions, setRawQuestions] = useState("");
  const [revealedAnswers, setRevealedAnswers] = useState({});
  const [userQuestion, setUserQuestion] = useState("");
  const [manualAnswer, setManualAnswer] = useState("");
  const [sources, setSources] = useState([]);
  const [expandedSources, setExpandedSources] = useState({});
  const [selectedSummaryStyle, setSelectedSummaryStyle] = useState("concise");
  const [summary, setSummary] = useState("");
  const [summaryPages, setSummaryPages] = useState([]);
  const [summaryResultStyle, setSummaryResultStyle] = useState("");
  const [summaryChunksUsed, setSummaryChunksUsed] = useState(0);
  const [uploadLoading, setUploadLoading] = useState(false);
  const [generateLoading, setGenerateLoading] = useState(false);
  const [askLoading, setAskLoading] = useState(false);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [activeTool, setActiveTool] = useState("generate");
  const [notice, setNotice] = useState(null);

  useEffect(() => {
    if (!firebaseConfigured) {
      return undefined;
    }

    return onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setAuthLoading(false);
    });
  }, []);

  const showNotice = (type, message) => {
    setNotice({ type, message });
    window.clearTimeout(showNotice.timer);
    showNotice.timer = window.setTimeout(() => setNotice(null), 4500);
  };

  function selectFiles(selectedFiles) {
    setGeneratedQuestions([]);
    setRawQuestions("");
    setRevealedAnswers({});
    setManualAnswer("");
    setSources([]);
    setSummary("");
    setSummaryPages([]);
    setSummaryResultStyle("");
    setSummaryChunksUsed(0);
    const nextFiles = Array.from(selectedFiles || []);
    if (!nextFiles.length) return setFiles([]);

    const invalidFile = nextFiles.find((selectedFile) => {
      const extension = selectedFile.name.split(".").pop()?.toLowerCase();
      return !["pdf", "txt"].includes(extension);
    });
    if (invalidFile) {
      setFiles([]);
      showNotice("error", `${invalidFile.name} is not a PDF or TXT document.`);
      return;
    }
    setFiles(nextFiles);
    setDocId("");
    setUploadedFileName("");
    setChunkCount(0);
  }

  async function uploadFile() {
    if (!files.length) {
      showNotice("error", "Choose one or more documents before uploading.");
      return;
    }
    try {
      setUploadLoading(true);
      const formData = new FormData();
      files.forEach((selectedFile) => formData.append("files", selectedFile));
      const response = await fetch(`${API_BASE_URL}/upload-multiple`, {
        method: "POST",
        body: formData,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "File upload failed.");
      setDocId(data.doc_id);
      setUploadedFileName((data.filenames || []).join(", "));
      setChunkCount(data.chunks_created);
      showNotice("success", `${data.files_processed} document${data.files_processed === 1 ? "" : "s"} processed and ready to study.`);
    } catch (error) {
      showNotice("error", error.message || "Could not upload the document.");
    } finally {
      setUploadLoading(false);
    }
  }

  async function generateQuestions() {
    if (!docId) return showNotice("error", "Upload a document first.");
    if (questionCount < 1 || questionCount > 50) {
      return showNotice("error", "Choose between 1 and 50 questions.");
    }
    try {
      setGenerateLoading(true);
      setGeneratedQuestions([]);
      setRawQuestions("");
      setRevealedAnswers({});
      const response = await fetch(`${API_BASE_URL}/generate-questions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          doc_id: docId,
          question_count: Number(questionCount),
          question_type: questionType,
          difficulty,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Generation failed.");
      setGeneratedQuestions(data.questions || []);
      setRawQuestions(data.raw_questions || "");
      showNotice("success", "Your study set is ready.");
    } catch (error) {
      showNotice("error", error.message || "Could not generate questions.");
    } finally {
      setGenerateLoading(false);
    }
  }

  async function askQuestion() {
    if (!docId) return showNotice("error", "Upload a document first.");
    if (!userQuestion.trim()) return showNotice("error", "Type a question first.");
    try {
      setAskLoading(true);
      setManualAnswer("");
      setSources([]);
      const response = await fetch(`${API_BASE_URL}/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ doc_id: docId, question: userQuestion }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Could not find an answer.");
      setManualAnswer(data.answer);
      setSources(data.sources || []);
    } catch (error) {
      showNotice("error", error.message || "Could not answer that question.");
    } finally {
      setAskLoading(false);
    }
  }

  async function generateSummary() {
    if (!docId) return showNotice("error", "Upload a document first.");
    try {
      setSummaryLoading(true);
      setSummary("");
      setSummaryPages([]);
      setSummaryResultStyle("");
      setSummaryChunksUsed(0);
      const response = await fetch(`${API_BASE_URL}/generate-summary`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          doc_id: docId,
          summary_style: selectedSummaryStyle,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.detail || "Summary generation failed.");
      setSummary(data.summary);
      setSummaryPages(data.covered_pages || []);
      setSummaryResultStyle(data.summary_style || selectedSummaryStyle);
      setSummaryChunksUsed(data.total_chunks_used || 0);
      showNotice("success", "Your document summary is ready.");
    } catch (error) {
      showNotice("error", error.message || "Could not summarize the document.");
    } finally {
      setSummaryLoading(false);
    }
  }

  function clearAll() {
    setFiles([]);
    setDocId("");
    setUploadedFileName("");
    setChunkCount(0);
    setGeneratedQuestions([]);
    setRawQuestions("");
    setRevealedAnswers({});
    setUserQuestion("");
    setManualAnswer("");
    setSources([]);
    setExpandedSources({});
    setSummary("");
    setSummaryPages([]);
    setSummaryResultStyle("");
    setSummaryChunksUsed(0);
    setNotice(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function copyText(text, label) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      showNotice("success", `${label} copied to clipboard.`);
    } catch {
      showNotice("error", "Clipboard access was unavailable.");
    }
  }

  async function downloadSummaryPdf() {
    if (!summary) return;

    const { jsPDF } = await import("jspdf");
    const pdf = new jsPDF({ unit: "pt", format: "a4" });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 48;
    const contentWidth = pageWidth - (margin * 2);
    const styleLabel = summaryResultStyle.replace("_", " ");
    const plainSummary = summary
      .replace(/```[\s\S]*?```/g, (block) => block.replace(/```[^\n]*\n?|```/g, ""))
      .replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/^#{1,6}\s+/gm, "")
      .replace(/^\s*[-*+]\s+/gm, "- ")
      .replace(/^\s*\d+\.\s+/gm, (match) => match.trimStart())
      .replace(/[*_~`>]/g, "")
      .replace(/[–—]/g, "-")
      .replace(/[“”]/g, "\"")
      .replace(/[‘’]/g, "'");

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(18);
    pdf.setTextColor(23, 33, 27);
    pdf.text("Document Summary", margin, 58);

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(10);
    pdf.setTextColor(88, 101, 93);
    pdf.text(
      `${styleLabel} | ${summaryChunksUsed} chunks | Pages: ${summaryPages.join(", ")}`,
      margin,
      78,
    );

    pdf.setDrawColor(221, 227, 221);
    pdf.line(margin, 90, pageWidth - margin, 90);

    pdf.setFontSize(11);
    pdf.setTextColor(52, 65, 57);
    const lines = pdf.splitTextToSize(plainSummary, contentWidth);
    let y = 114;

    lines.forEach((line) => {
      if (y > pageHeight - 55) {
        pdf.addPage();
        y = 52;
      }
      pdf.text(line, margin, y);
      y += 16;
    });

    const pageCount = pdf.getNumberOfPages();
    for (let page = 1; page <= pageCount; page += 1) {
      pdf.setPage(page);
      pdf.setFontSize(9);
      pdf.setTextColor(130, 140, 134);
      pdf.text(`Page ${page} of ${pageCount}`, pageWidth - margin, pageHeight - 25, {
        align: "right",
      });
    }

    const baseName = (files.length > 1 ? "document-collection" : uploadedFileName || "document")
      .replace(/\.[^.]+$/, "")
      .replace(/[^a-z0-9_-]+/gi, "-")
      .replace(/^-|-$/g, "");
    pdf.save(`${baseName || "document"}-${summaryResultStyle}-summary.pdf`);
  }

  const totalFileSize = files.reduce((total, selectedFile) => total + selectedFile.size, 0);
  const fileSize = files.length ? `${(totalFileSize / 1024 / 1024).toFixed(2)} MB total` : "";
  const questionsCopyText = generatedQuestions.length
    ? generatedQuestions.map((item, index) => (
      `${index + 1}. ${item.question}\nAnswer: ${item.answer}\nExplanation: ${item.explanation || ""}`
    )).join("\n\n")
    : rawQuestions;

  if (authLoading) {
    return (
      <div className="authLoading">
        <span className="authLoadingMark">✦</span>
        <span>Opening StudyFlow...</span>
      </div>
    );
  }

  if (!currentUser) {
    return <AuthPage />;
  }

  return (
    <div className="appShell">
      <aside className="sidebar">
        <div className="brand">
          <span className="brandMark"><Icon name="sparkles" size={22} /></span>
          <span>Study<span>Flow</span></span>
        </div>

        <nav>
          <button className="navItem active"><Icon name="book" /> Workspace</button>
          <button className="navItem" onClick={() => setActiveTool("generate")}>
            <Icon name="wand" /> Question sets
          </button>
          <button className="navItem" onClick={() => setActiveTool("summary")}>
            <Icon name="summary" /> Summaries
          </button>
          <button className="navItem" onClick={() => setActiveTool("ask")}>
            <Icon name="message" /> Ask document
          </button>
        </nav>

        <div className="sidebarCard">
          <div className="sidebarCardIcon"><Icon name="sparkles" size={18} /></div>
          <strong>Study smarter</strong>
          <p>Every answer is grounded in your uploaded material.</p>
        </div>
        <p className="version">RAG workspace · v1.0</p>
      </aside>

      <main className="main">
        <header className="topbar">
          <div>
            <p className="overline">AI STUDY WORKSPACE</p>
            <h1>Turn documents into knowledge.</h1>
            <p className="intro">Upload your material, create a tailored study set, or ask questions with source-backed answers.</p>
          </div>
          <div className="topbarActions">
            <div className={`statusPill ${docId ? "ready" : ""}`}>
              <span />
              {docId ? "Document ready" : "Waiting for document"}
            </div>
            <div className="userMenu">
              <span className="userAvatar">
                {currentUser.photoURL
                  ? <img src={currentUser.photoURL} alt="" referrerPolicy="no-referrer" />
                  : (currentUser.displayName || currentUser.email || "U")[0].toUpperCase()}
              </span>
              <span className="userIdentity">
                <strong>{currentUser.displayName || "StudyFlow user"}</strong>
                <small>{currentUser.email}</small>
              </span>
              <button type="button" onClick={() => signOut(auth)}>Sign out</button>
            </div>
          </div>
        </header>

        {notice && (
          <div className={`toast ${notice.type}`}>
            <Icon name={notice.type === "success" ? "check" : "alert"} />
            <span>{notice.message}</span>
            <button onClick={() => setNotice(null)} aria-label="Dismiss"><Icon name="close" size={17} /></button>
          </div>
        )}

        <section className="uploadSection">
          <div className="sectionHeading">
            <div className="stepNumber">01</div>
            <div>
              <h2>Add your source</h2>
              <p>One or more PDF or plain-text files, up to your server limit.</p>
            </div>
            {(files.length > 0 || docId) && (
              <button className="ghostButton danger" onClick={clearAll}>
                <Icon name="trash" size={17} /> Clear
              </button>
            )}
          </div>

          <input
            ref={fileInputRef}
            id="fileInput"
            className="hiddenInput"
            type="file"
            accept=".pdf,.txt"
            multiple
            onChange={(event) => selectFiles(event.target.files)}
          />

          {!files.length ? (
            <div
              className={`dropZone ${dragging ? "dragging" : ""}`}
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDragging(false);
                selectFiles(event.dataTransfer.files);
              }}
            >
              <div className="uploadIcon"><Icon name="upload" size={27} /></div>
              <div>
                <strong>Drop documents here</strong>
                <p>or click to browse and select multiple files</p>
              </div>
              <span className="fileTypes">PDF · TXT</span>
            </div>
          ) : (
            <div className={`selectedFile ${docId ? "processed" : ""}`}>
              <div className="fileIcon"><Icon name="file" size={24} /></div>
              <div className="fileDetails">
                <strong>{docId ? uploadedFileName : files.map((selectedFile) => selectedFile.name).join(", ")}</strong>
                <span>{files.length} file{files.length === 1 ? "" : "s"} · {fileSize}{docId && ` · ${chunkCount} searchable chunks`}</span>
              </div>
              {docId ? (
                <span className="readyBadge"><Icon name="check" size={15} /> Ready</span>
              ) : (
                <button className="primaryButton" onClick={uploadFile} disabled={uploadLoading}>
                  {uploadLoading ? <><span className="spinner" /> Processing</> : <>Process document <Icon name="arrow" size={17} /></>}
                </button>
              )}
            </div>
          )}
        </section>

        <section className={`workspace ${!docId ? "locked" : ""}`}>
          <div className="sectionHeading workspaceHeading">
            <div className="stepNumber">02</div>
            <div>
              <h2>Explore your document</h2>
              <p>Choose a tool and let the workspace do the heavy lifting.</p>
            </div>
          </div>

          <div className="toolTabs">
            <button className={activeTool === "generate" ? "active" : ""} onClick={() => setActiveTool("generate")}>
              <Icon name="wand" /> Generate questions
            </button>
            <button className={activeTool === "summary" ? "active" : ""} onClick={() => setActiveTool("summary")}>
              <Icon name="summary" /> Summarize
            </button>
            <button className={activeTool === "ask" ? "active" : ""} onClick={() => setActiveTool("ask")}>
              <Icon name="message" /> Ask the document
            </button>
          </div>

          {!docId && (
            <div className="lockedMessage"><Icon name="upload" /> Process a document to unlock your AI workspace.</div>
          )}

          {activeTool === "generate" ? (
            <div className="toolPanel">
              <div className="controlGrid">
                <div className="controlGroup">
                  <label>Question format</label>
                  <div className="segmented">
                    {[["mixed", "Mixed"], ["mcq", "MCQ"], ["short_answer", "Short"], ["essay", "Essay"]].map(([value, label]) => (
                      <button key={value} className={questionType === value ? "active" : ""} onClick={() => setQuestionType(value)}>{label}</button>
                    ))}
                  </div>
                </div>

                <div className="controlGroup">
                  <label>Difficulty</label>
                  <div className="segmented">
                    {["easy", "medium", "hard"].map((value) => (
                      <button key={value} className={difficulty === value ? "active" : ""} onClick={() => setDifficulty(value)}>
                        {value[0].toUpperCase() + value.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="controlGroup countGroup">
                  <label htmlFor="questionCount">Number of questions</label>
                  <div className="numberControl">
                    <button onClick={() => setQuestionCount((count) => Math.max(1, Number(count) - 1))}>−</button>
                    <input id="questionCount" type="number" min="1" max="50" value={questionCount} onChange={(event) => setQuestionCount(event.target.value)} />
                    <button onClick={() => setQuestionCount((count) => Math.min(50, Number(count) + 1))}>+</button>
                  </div>
                </div>
              </div>

              <button className="actionButton" onClick={generateQuestions} disabled={generateLoading || !docId}>
                {generateLoading ? <><span className="spinner" /> Building your study set…</> : <><Icon name="sparkles" /> Generate study set <Icon name="arrow" size={18} /></>}
              </button>

              {(generatedQuestions.length > 0 || rawQuestions) && (
                <div className="resultCard">
                  <div className="resultTop">
                    <div><span className="resultLabel">GENERATED STUDY SET</span><h3>{generatedQuestions.length || questionCount} {difficulty} questions</h3></div>
                    <button className="copyButton" onClick={() => copyText(questionsCopyText, "Study set")}><Icon name="copy" size={17} /> Copy all</button>
                  </div>
                  {generatedQuestions.length > 0 ? (
                    <div className="questionList">
                      {generatedQuestions.map((item, index) => {
                        const isRevealed = Boolean(revealedAnswers[index]);
                        return (
                          <article className="questionCard" key={`${item.question}-${index}`}>
                            <div className="questionMeta">
                              <span className="questionNumber">{String(index + 1).padStart(2, "0")}</span>
                              <span className={`typeBadge ${item.type}`}>{item.type?.replace("_", " ")}</span>
                              <span className={`difficultyBadge ${item.difficulty || difficulty}`}>{item.difficulty || difficulty}</span>
                              {item.source_page && <span className="questionSource">Page {item.source_page}</span>}
                            </div>
                            <h4>{item.question}</h4>
                            {item.options?.length > 0 && (
                              <div className="optionList">
                                {item.options.map((option, optionIndex) => (
                                  <div
                                    className={`option ${isRevealed && option === item.answer ? "correct" : ""}`}
                                    key={option}
                                  >
                                    <span>{String.fromCharCode(65 + optionIndex)}</span>{option}
                                  </div>
                                ))}
                              </div>
                            )}
                            <button
                              className="revealButton"
                              onClick={() => setRevealedAnswers((current) => ({ ...current, [index]: !current[index] }))}
                            >
                              <Icon name="chevron" size={16} />
                              {isRevealed ? "Hide answer" : "Reveal answer"}
                            </button>
                            {isRevealed && (
                              <div className="answerReveal">
                                <strong>Answer</strong>
                                <p>{item.answer}</p>
                                {item.explanation && <small>{item.explanation}</small>}
                              </div>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="resultContent">{rawQuestions}</div>
                  )}
                </div>
              )}
            </div>
          ) : activeTool === "summary" ? (
            <div className="toolPanel">
              <div className="summaryIntro">
                <div>
                  <span className="resultLabel">SUMMARY STYLE</span>
                  <h3>Choose how you want to review the document</h3>
                </div>
              </div>
              <div className="summaryOptions">
                {[
                  ["concise", "Concise", "A quick, focused overview"],
                  ["detailed", "Detailed", "A thorough section-by-section review"],
                  ["study_notes", "Study notes", "Key concepts, facts, and takeaways"],
                ].map(([value, label, description]) => (
                  <button
                    key={value}
                    className={selectedSummaryStyle === value ? "active" : ""}
                    onClick={() => setSelectedSummaryStyle(value)}
                  >
                    <span className="summaryOptionIcon"><Icon name="summary" size={18} /></span>
                    <strong>{label}</strong>
                    <small>{description}</small>
                    <span className="radioDot" />
                  </button>
                ))}
              </div>
              <button className="actionButton" onClick={generateSummary} disabled={summaryLoading || !docId}>
                {summaryLoading ? <><span className="spinner" /> Generating summary...</> : <><Icon name="sparkles" /> Generate summary <Icon name="arrow" size={18} /></>}
              </button>

              {summary && (
                <div className="resultCard">
                  <div className="resultTop">
                    <div>
                      <span className="resultLabel">DOCUMENT SUMMARY</span>
                      <h3>{summaryResultStyle.replace("_", " ")} summary</h3>
                      <small>{summaryChunksUsed} chunks used</small>
                    </div>
                    <div className="resultActions">
                      <button className="copyButton" onClick={() => copyText(summary, "Summary")}><Icon name="copy" size={17} /> Copy summary</button>
                      <button className="copyButton" onClick={downloadSummaryPdf}><Icon name="download" size={17} /> Download PDF</button>
                    </div>
                  </div>
                  <div className="summaryContent markdownResult">
                    <ReactMarkdown>{summary}</ReactMarkdown>
                  </div>
                  {summaryPages.length > 0 && (
                    <div className="sourceRow">
                      <span>Covered pages</span>
                      {summaryPages.map((page) => <span className="pageChip" key={page}>Page {page}</span>)}
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="toolPanel">
              <div className="askBox">
                <textarea
                  placeholder="Ask anything about your document…"
                  value={userQuestion}
                  onChange={(event) => setUserQuestion(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) askQuestion();
                  }}
                />
                <div className="askFooter">
                  <span>Press Ctrl + Enter to ask</span>
                  <button className="actionButton compact" onClick={askQuestion} disabled={askLoading || !docId}>
                    {askLoading ? <><span className="spinner" /> Searching…</> : <>Ask AI <Icon name="arrow" size={17} /></>}
                  </button>
                </div>
              </div>

              {manualAnswer && (
                <div className="resultCard answerCard">
                  <div className="resultTop">
                    <div><span className="resultLabel">DOCUMENT ANSWER</span><h3>Based on your source</h3></div>
                    <button className="copyButton" onClick={() => copyText(manualAnswer, "Answer")}><Icon name="copy" size={17} /> Copy</button>
                  </div>
                  <div className="answerText">{manualAnswer}</div>
                  {sources.length > 0 && (
                    <div className="sourceSection">
                      <div className="sourceSectionTitle">
                        <span>Retrieved sources</span>
                        <small>{sources.length} relevant passages</small>
                      </div>
                      <div className="sourceList">
                        {sources.map((source, index) => (
                          <article className="sourceCard" key={`${source.page}-${source.chunk_index}-${index}`}>
                            <button
                              className="sourceHeader"
                              onClick={() => setExpandedSources((current) => ({ ...current, [index]: !current[index] }))}
                            >
                              <span className="sourcePage"><Icon name="file" size={16} /> Page {source.page}</span>
                              <span className="sourceFile">{source.filename}</span>
                              {source.relevance != null && <span className="relevance">{source.relevance}% match</span>}
                              <Icon name="chevron" size={16} />
                            </button>
                            {expandedSources[index] && <p className="sourceExcerpt">{source.excerpt}</p>}
                          </article>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}

export default App;

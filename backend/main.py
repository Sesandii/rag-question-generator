import os
import json
import re
import uuid
import fitz  # PyMuPDF
import requests
from pathlib import Path
from dotenv import load_dotenv

from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from sentence_transformers import SentenceTransformer
import chromadb


load_dotenv()

OPENROUTER_API_KEY = os.getenv("OPENROUTER_API_KEY")
OPENROUTER_MODEL = os.getenv("OPENROUTER_MODEL")

if not OPENROUTER_API_KEY:
    raise RuntimeError("OPENROUTER_API_KEY is missing in .env")

if not OPENROUTER_MODEL:
    raise RuntimeError("OPENROUTER_MODEL is missing in .env")


app = FastAPI(title="RAG Question Generator")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

UPLOAD_DIR = Path("uploads")
UPLOAD_DIR.mkdir(exist_ok=True)

# Local embedding model
embedding_model = SentenceTransformer("all-MiniLM-L6-v2")

# Local Chroma vector database
chroma_client = chromadb.PersistentClient(path="./chroma_db")
collection = chroma_client.get_or_create_collection(name="document_chunks")


class AskRequest(BaseModel):
    question: str
    doc_id: str | None = None


class GenerateRequest(BaseModel):
    doc_id: str
    question_count: int = 10
    question_type: str = "mixed"  # mcq, short_answer, essay, mixed
    difficulty: str = "medium"


class SummaryRequest(BaseModel):
    doc_id: str
    summary_style: str = "concise"  # concise, detailed, study_notes


def extract_text_from_pdf(file_path: str) -> list[dict]:
    doc = fitz.open(file_path)
    pages = []

    for page_number, page in enumerate(doc, start=1):
        text = page.get_text()
        if text.strip():
            pages.append({
                "page": page_number,
                "text": text
            })

    return pages


def extract_text_from_txt(file_path: str) -> list[dict]:
    with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
        text = f.read()

    return [{"page": 1, "text": text}]


def split_text(text: str, chunk_size: int = 900, overlap: int = 150) -> list[str]:
    chunks = []
    start = 0

    while start < len(text):
        end = start + chunk_size
        chunk = text[start:end]

        if chunk.strip():
            chunks.append(chunk.strip())

        start += chunk_size - overlap

    return chunks


def create_embeddings(texts: list[str]) -> list[list[float]]:
    return embedding_model.encode(texts, normalize_embeddings=True).tolist()


def call_openrouter(messages: list[dict], temperature: float = 0.3) -> str:
    response = requests.post(
        "https://openrouter.ai/api/v1/chat/completions",
        headers={
            "Authorization": f"Bearer {OPENROUTER_API_KEY}",
            "Content-Type": "application/json",
            "HTTP-Referer": "http://localhost:5173",
            "X-Title": "RAG Question Generator"
        },
        json={
            "model": OPENROUTER_MODEL,
            "messages": messages,
            "temperature": temperature
        },
        timeout=60
    )

    if response.status_code != 200:
        raise HTTPException(
            status_code=response.status_code,
            detail=response.text
        )

    data = response.json()
    return data["choices"][0]["message"]["content"]


def parse_json_response(content: str) -> dict | list:
    """Parse JSON even when a model wraps it in a Markdown code fence."""
    cleaned = content.strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*```$", "", cleaned)

    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        match = re.search(r"(\{.*\}|\[.*\])", cleaned, flags=re.DOTALL)
        if not match:
            raise ValueError("The model did not return valid JSON.")
        return json.loads(match.group(1))


def get_document_context(doc_id: str, limit: int = 30) -> tuple[str, list[dict]]:
    stored = collection.get(
        where={"doc_id": doc_id},
        include=["documents", "metadatas"],
        limit=limit
    )

    if not stored["documents"]:
        raise HTTPException(status_code=404, detail="Document not found")

    context_parts = []
    for document, metadata in zip(stored["documents"], stored["metadatas"]):
        context_parts.append(f"[Page {metadata['page']}]\n{document}")

    return "\n\n".join(context_parts), stored["metadatas"]


@app.get("/")
def health_check():
    return {"message": "RAG backend is running"}


@app.post("/upload")
async def upload_document(file: UploadFile = File(...)):
    result = await index_uploaded_documents([file])
    return {
        "message": "Document uploaded and indexed successfully",
        "doc_id": result["doc_id"],
        "filename": result["filenames"][0],
        "chunks_created": result["chunks_created"]
    }


@app.post("/upload-multiple")
async def upload_multiple_documents(files: list[UploadFile] = File(...)):
    if not files:
        raise HTTPException(status_code=400, detail="Choose at least one document.")

    result = await index_uploaded_documents(files)
    return {
        "message": "Documents uploaded and indexed successfully",
        **result
    }


async def index_uploaded_documents(files: list[UploadFile]) -> dict:
    filenames = [Path(file.filename or "document").name for file in files]
    invalid_files = [
        filename for filename in filenames
        if Path(filename).suffix.lower() not in {".pdf", ".txt"}
    ]
    if invalid_files:
        raise HTTPException(
            status_code=400,
            detail=f"Only PDF and TXT files are supported: {', '.join(invalid_files)}"
        )

    doc_id = str(uuid.uuid4())
    all_chunk_texts = []
    all_ids = []
    all_metadata = []

    for document_index, (file, filename) in enumerate(zip(files, filenames)):
        saved_path = UPLOAD_DIR / f"{doc_id}_{document_index}_{filename}"

        with open(saved_path, "wb") as saved_file:
            saved_file.write(await file.read())

        if Path(filename).suffix.lower() == ".pdf":
            pages = extract_text_from_pdf(str(saved_path))
        else:
            pages = extract_text_from_txt(str(saved_path))

        for page in pages:
            chunks = split_text(page["text"])

            for chunk_index, chunk in enumerate(chunks):
                chunk_id = (
                    f"{doc_id}_document_{document_index}_"
                    f"page_{page['page']}_chunk_{chunk_index}"
                )

                all_ids.append(chunk_id)
                all_chunk_texts.append(chunk)
                all_metadata.append({
                    "doc_id": doc_id,
                    "document_index": document_index,
                    "filename": filename,
                    "page": page["page"],
                    "chunk_index": chunk_index
                })

    if not all_chunk_texts:
        raise HTTPException(
            status_code=400,
            detail="No readable text found in the selected documents."
        )

    embeddings = create_embeddings(all_chunk_texts)

    collection.add(
        ids=all_ids,
        documents=all_chunk_texts,
        embeddings=embeddings,
        metadatas=all_metadata
    )

    return {
        "doc_id": doc_id,
        "filenames": filenames,
        "files_processed": len(filenames),
        "chunks_created": len(all_chunk_texts)
    }


@app.post("/ask")
def ask_question(request: AskRequest):
    query_embedding = create_embeddings([request.question])[0]

    where_filter = {"doc_id": request.doc_id} if request.doc_id else None

    results = collection.query(
        query_embeddings=[query_embedding],
        n_results=5,
        where=where_filter,
        include=["documents", "metadatas", "distances"]
    )

    retrieved_chunks = results["documents"][0]
    metadatas = results["metadatas"][0]
    distances = results["distances"][0]

    context = "\n\n".join(
        [
            f"Source page {metadatas[i]['page']}:\n{retrieved_chunks[i]}"
            for i in range(len(retrieved_chunks))
        ]
    )

    messages = [
        {
            "role": "system",
            "content": (
                "You are a helpful study assistant. "
                "Answer only using the given document context. "
                "If the answer is not in the context, say you cannot find it in the document."
            )
        },
        {
            "role": "user",
            "content": f"""
Document context:
{context}

Question:
{request.question}

Give a clear answer. Mention the source page if possible.
"""
        }
    ]

    answer = call_openrouter(messages)

    sources = []
    seen_sources = set()
    for index, metadata in enumerate(metadatas):
        source_key = (metadata.get("page"), metadata.get("chunk_index"))
        if source_key in seen_sources:
            continue
        seen_sources.add(source_key)
        sources.append({
            **metadata,
            "excerpt": retrieved_chunks[index].strip(),
            "relevance": round(max(0, 1 - distances[index]) * 100)
        })

    return {
        "question": request.question,
        "answer": answer,
        "sources": sources
    }


@app.post("/generate-questions")
def generate_questions(request: GenerateRequest):
    if request.question_type not in {"mixed", "mcq", "short_answer", "essay"}:
        raise HTTPException(status_code=400, detail="Invalid question type")
    if request.difficulty not in {"easy", "medium", "hard"}:
        raise HTTPException(status_code=400, detail="Invalid difficulty level")
    if request.question_count < 1 or request.question_count > 50:
        raise HTTPException(status_code=400, detail="Question count must be between 1 and 50")

    context, _ = get_document_context(request.doc_id)

    messages = [
        {
            "role": "system",
            "content": (
                "You are an expert teacher. "
                "Generate study questions and answers only from the given document context. "
                "Do not use outside knowledge. Return valid JSON only."
            )
        },
        {
            "role": "user",
            "content": f"""
Document context:
{context}

Task:
Generate {request.question_count} {request.difficulty} level questions.

Question type:
{request.question_type}

Rules:
1. Use only the document context.
2. For MCQs, provide exactly 4 options and put the full correct option text in "answer".
3. For short-answer and essay questions, use an empty options array.
4. Include the source page number from the context for every question.
5. Use type values "mcq", "short_answer", or "essay".
6. Use difficulty values "easy", "medium", or "hard".
7. Do not include Markdown or code fences.

Return this exact JSON shape:
{{
  "questions": [
    {{
      "type": "mcq",
      "difficulty": "{request.difficulty}",
      "question": "Question text",
      "options": ["Option A", "Option B", "Option C", "Option D"],
      "answer": "Correct answer",
      "explanation": "Brief explanation grounded in the document",
      "source_page": 1
    }}
  ]
}}
"""
        }
    ]

    generated = call_openrouter(messages, temperature=0.4)

    try:
        parsed = parse_json_response(generated)
        questions = parsed.get("questions", []) if isinstance(parsed, dict) else parsed
        if not isinstance(questions, list):
            raise ValueError("Questions must be a list.")
    except (ValueError, json.JSONDecodeError):
        questions = []

    return {
        "doc_id": request.doc_id,
        "questions": questions,
        "raw_questions": generated if not questions else None
    }


@app.post("/generate-summary")
def generate_summary(request: SummaryRequest):
    summary_guides = {
        "concise": "Write a 150-250 word quick overview.",
        "detailed": (
            "Write a 600-900 word detailed summary organized page-by-page or "
            "section-by-section."
        ),
        "study_notes": (
            "Write 800-1200 words of exam-focused study notes with definitions, "
            "key points, examples, activities, and takeaways."
        )
    }
    if request.summary_style not in summary_guides:
        raise HTTPException(status_code=400, detail="Invalid summary style")

    stored = collection.get(
        where={"doc_id": request.doc_id},
        include=["documents", "metadatas"]
    )

    documents = stored.get("documents") or []
    metadatas = stored.get("metadatas") or []
    if not documents:
        raise HTTPException(status_code=404, detail="Document not found")

    chunks = sorted(
        zip(documents, metadatas),
        key=lambda item: (
            int(item[1].get("document_index", 0)),
            int(item[1].get("page", 0)),
            int(item[1].get("chunk_index", 0))
        )
    )
    context = "\n\n".join(
        (
            f"[Document: {metadata.get('filename', 'Document')}; "
            f"Page {metadata['page']}; chunk {metadata.get('chunk_index', 0)}]\n"
            f"{document}"
        )
        for document, metadata in chunks
    )
    pages = sorted({int(metadata["page"]) for _, metadata in chunks})

    messages = [
        {
            "role": "system",
            "content": (
                "You summarize documents faithfully using only the provided document "
                "context. Do not add unsupported outside knowledge. Cover every "
                "meaningful page in the context. Do not say a page is missing unless "
                "it is truly absent from the provided context. Mention title, closing, "
                "or thank-you pages only briefly, or skip them when they contain no "
                "meaningful content."
            )
        },
        {
            "role": "user",
            "content": f"""
Document context:
{context}

Task:
{summary_guides[request.summary_style]}

Rules:
1. Use readable Markdown and only facts supported by the context.
2. Cover all meaningful pages, following the document's page and section order.
3. Before finalizing, proofread the entire summary and correct spelling,
   grammar, punctuation, and awkward phrasing without changing the meaning
   or adding unsupported information.
4. End with these three clearly labeled lines:
   Covered pages: {", ".join(map(str, pages))}
   Skipped pages: None, unless a page present in the context was intentionally skipped
   Important notes: <brief limitations or notable document details>
"""
        }
    ]

    summary = call_openrouter(messages, temperature=0.2)
    return {
        "doc_id": request.doc_id,
        "summary_style": request.summary_style,
        "summary": summary,
        "covered_pages": pages,
        "total_chunks_used": len(chunks)
    }

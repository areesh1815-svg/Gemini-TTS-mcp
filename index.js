import express from "express";
import { randomUUID } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";

// ---- Config ----
const PORT = process.env.PORT || 3000;
const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const MODEL = "gemini-2.5-flash-preview-tts";

if (!GEMINI_API_KEY) {
  console.error("Missing GEMINI_API_KEY environment variable.");
}

// All current free-tier Gemini TTS voices
const VOICES = [
  "Achernar", "Achird", "Algenib", "Algieba", "Alnilam", "Aoede", "Autonoe",
  "Callirrhoe", "Charon", "Despina", "Enceladus", "Erinome", "Fenrir",
  "Gacrux", "Iapetus", "Kore", "Laomedeia", "Leda", "Orus", "Puck",
  "Pulcherrima", "Rasalgethi", "Sadachbia", "Sadaltager", "Schedar",
  "Sulafat", "Umbriel", "Vindemiatrix", "Zephyr", "Zubenelgenubi"
];

// ---- Helpers ----

// Wrap raw 16-bit PCM audio in a WAV header so it plays in normal audio players
function pcmToWav(pcmData, sampleRate = 24000, numChannels = 1, bitsPerSample = 16) {
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = pcmData.length;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); // PCM format
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(byteRate, 28);
  buffer.writeUInt16LE(blockAlign, 32);
  buffer.writeUInt16LE(bitsPerSample, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataSize, 40);
  pcmData.copy(buffer, 44);

  return buffer;
}

async function callGeminiTTS({ text, voice, style }) {
  const chosenVoice = VOICES.includes(voice) ? voice : "Kore";
  const promptText = style ? `${style}: ${text}` : text;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${GEMINI_API_KEY}`;

  const body = {
    contents: [{ parts: [{ text: promptText }] }],
    generationConfig: {
      responseModalities: ["AUDIO"],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: chosenVoice }
        }
      }
    }
  };

  const resp = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });

  if (!resp.ok) {
    const errText = await resp.text();
    throw new Error(`Gemini API error (${resp.status}): ${errText}`);
  }

  const data = await resp.json();
  const part = data?.candidates?.[0]?.content?.parts?.[0];
  const pcmBase64 = part?.inlineData?.data;

  if (!pcmBase64) {
    throw new Error("No audio returned from Gemini API. Response: " + JSON.stringify(data));
  }

  const pcmBuffer = Buffer.from(pcmBase64, "base64");
  const wavBuffer = pcmToWav(pcmBuffer);
  return wavBuffer.toString("base64");
}

// ---- MCP server setup ----

function buildServer() {
  const server = new McpServer({ name: "gemini-tts", version: "1.0.0" });

  server.registerTool(
    "generate_speech",
    {
      title: "Generate Speech",
      description:
        "Convert text into spoken audio using Google Gemini TTS. Returns a WAV audio file. " +
        "Optionally choose a voice (default 'Kore') and a plain-language style instruction " +
        "such as 'say cheerfully' or 'speak in a calm, formal tone'.",
      inputSchema: {
        text: z.string().describe("The text to convert to speech"),
        voice: z
          .string()
          .optional()
          .describe(`Voice name. One of: ${VOICES.join(", ")}`),
        style: z
          .string()
          .optional()
          .describe("Optional plain-language style/tone instruction, e.g. 'say cheerfully'")
      }
    },
    async ({ text, voice, style }) => {
      try {
        const base64Wav = await callGeminiTTS({ text, voice, style });
        return {
          content: [
            {
              type: "audio",
              data: base64Wav,
              mimeType: "audio/wav"
            }
          ]
        };
      } catch (err) {
        return {
          content: [{ type: "text", text: `Error generating speech: ${err.message}` }],
          isError: true
        };
      }
    }
  );

  server.registerTool(
    "list_voices",
    {
      title: "List Available Voices",
      description: "List all available Gemini TTS voice names.",
      inputSchema: {}
    },
    async () => ({
      content: [{ type: "text", text: VOICES.join(", ") }]
    })
  );

  return server;
}

// ---- Express + Streamable HTTP transport ----

const app = express();
app.use(express.json());

const transports = {};

app.post("/mcp", async (req, res) => {
  const sessionId = req.headers["mcp-session-id"];
  let transport;

  if (sessionId && transports[sessionId]) {
    transport = transports[sessionId];
  } else {
    transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: () => randomUUID(),
      onsessioninitialized: (sid) => {
        transports[sid] = transport;
      }
    });

    transport.onclose = () => {
      if (transport.sessionId) delete transports[transport.sessionId];
    };

    const server = buildServer();
    await server.connect(transport);
  }

  await transport.handleRequest(req, res, req.body);
});

app.get("/mcp", async (req, res) => {
  const sessionId = req.headers["mcp-session-id"];
  const transport = transports[sessionId];
  if (!transport) {
    res.status(400).send("Invalid or missing session ID");
    return;
  }
  await transport.handleRequest(req, res);
});

app.delete("/mcp", async (req, res) => {
  const sessionId = req.headers["mcp-session-id"];
  const transport = transports[sessionId];
  if (!transport) {
    res.status(400).send("Invalid or missing session ID");
    return;
  }
  await transport.handleRequest(req, res);
});

app.get("/", (req, res) => {
  res.send("Gemini TTS MCP server is running. Connect to /mcp");
});

app.listen(PORT, () => {
  console.log(`Gemini TTS MCP server listening on port ${PORT}`);
});

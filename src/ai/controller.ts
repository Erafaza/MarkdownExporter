import * as path from 'path';
import * as fs from 'fs';
import { ExportConfig, ExportMode } from '../types.js';
import { fallbackModeFromKeywords, parsePromptDetails } from './parser.js';

interface ModeAnchor {
  mode: ExportMode;
  examples: string[];
}

const MODE_ANCHORS: ModeAnchor[] = [
  {
    mode: 'all',
    examples: [
      'combine all scripts into one single markdown file',
      'put everything together in one big markdown document',
      'merge all code files into a single file',
    ],
  },
  {
    mode: 'each',
    examples: [
      'create one separate markdown file for each script',
      'export every single code file individually',
      'one markdown per file separately',
    ],
  },
  {
    mode: 'subfolder',
    examples: [
      'group exported markdown files by subfolder or directory',
      'make one markdown file for each folder like Gazebo and Rviz',
      'organize scripts by parent folder',
    ],
  },
  {
    mode: 'split',
    examples: [
      'split all files evenly across N markdown files',
      'divide the codebase into 3 equal markdown parts',
      'break scripts into several chunks or parts',
    ],
  },
];

export interface IntentResult {
  config: ExportConfig;
  confidence: number;
  engine: 'local-ai' | 'keyword-fallback';
}

type FeatureExtractor = (
  text: string,
  options: { pooling: 'mean'; normalize: boolean }
) => Promise<{ data: Float32Array | number[] }>;

function dotProduct(a: Float32Array | number[], b: Float32Array | number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    sum += a[i] * b[i];
  }
  return sum;
}

export class LocalAIController {
  private extractor: FeatureExtractor | null = null;
  private anchorEmbeddings: Array<{ mode: ExportMode; vector: Float32Array | number[] }> = [];
  private initPromise: Promise<void> | null = null;
  private readonly modelId = 'Xenova/all-MiniLM-L6-v2';

  constructor(
    private readonly extensionPath: string,
    private readonly cacheDir: string
  ) {}

  private async ensureInitialized(): Promise<boolean> {
    if (this.extractor) {
      return true;
    }

    if (!this.initPromise) {
      this.initPromise = this.loadModel();
    }

    try {
      await this.initPromise;
      return this.extractor !== null;
    } catch {
      this.initPromise = null;
      return false;
    }
  }

  private async loadModel(): Promise<void> {
    const transformers = await import('@huggingface/transformers');
    const localModelDir = path.join(this.extensionPath, 'models', 'all-MiniLM-L6-v2-q8');
    const hasBundledModel = fs.existsSync(path.join(localModelDir, 'config.json'));

    transformers.env.cacheDir = this.cacheDir;
    transformers.env.allowLocalModels = true;
    transformers.env.allowRemoteModels = !hasBundledModel;

    if (hasBundledModel) {
      transformers.env.localModelPath = path.join(this.extensionPath, 'models');
    }

    const modelSource = hasBundledModel ? 'all-MiniLM-L6-v2-q8' : this.modelId;

    const pipe = await transformers.pipeline('feature-extraction', modelSource, {
      dtype: 'q8',
    });

    this.extractor = pipe as unknown as FeatureExtractor;

    const vectors: Array<{ mode: ExportMode; vector: Float32Array | number[] }> = [];
    for (const anchor of MODE_ANCHORS) {
      for (const phrase of anchor.examples) {
        const output = await this.extractor(phrase, { pooling: 'mean', normalize: true });
        vectors.push({ mode: anchor.mode, vector: output.data });
      }
    }
    this.anchorEmbeddings = vectors;
  }

  public async interpretPrompt(prompt: string): Promise<IntentResult> {
    const details = parsePromptDetails(prompt);
    const ready = await this.ensureInitialized();

    let bestMode: ExportMode = fallbackModeFromKeywords(prompt, details.splitCount);
    let confidence = 1.0;
    let engine: 'local-ai' | 'keyword-fallback' = 'keyword-fallback';

    if (ready && this.extractor && this.anchorEmbeddings.length > 0) {
      const promptOutput = await this.extractor(prompt, {
        pooling: 'mean',
        normalize: true,
      });

      let highestScore = -1;
      for (const anchor of this.anchorEmbeddings) {
        const score = dotProduct(promptOutput.data, anchor.vector);
        if (score > highestScore) {
          highestScore = score;
          bestMode = anchor.mode;
        }
      }

      if (details.splitCount && details.splitCount > 1) {
        bestMode = 'split';
      }

      confidence = Math.max(0, Math.min(1, highestScore));
      engine = 'local-ai';
    }

    const config: ExportConfig = {
      mode: bestMode,
      extensions: details.extensions,
      splitCount: bestMode === 'split' ? (details.splitCount ?? 2) : undefined,
      outputDir: details.outputDir ?? 'markdown_docs',
      includeToc: details.includeToc,
      includeTree: details.includeTree,
    };

    return { config, confidence, engine };
  }
}
import * as path from 'path';
import { AgyResolver, ExecFileRunner, FsOperations, parseAgyModelsOutput } from '../../../src/core/AgyResolver';

const defaultUsrLocalCandidate = path.join(
  '/usr',
  'local',
  'bin',
  process.platform === 'win32' ? 'agy.exe' : 'agy',
);

describe('AgyResolver', () => {
  let mockFsOps: jest.Mocked<FsOperations>;
  let resolver: AgyResolver;

  beforeEach(() => {
    mockFsOps = {
      existsSync: jest.fn(),
      statSync: jest.fn(),
      accessSync: jest.fn(),
    };
    resolver = new AgyResolver(mockFsOps);
  });

  it('returns configured path if file exists and is executable', () => {
    mockFsOps.existsSync.mockReturnValue(true);
    mockFsOps.statSync.mockReturnValue({ isFile: () => true });
    mockFsOps.accessSync.mockReturnValue(undefined);

    const resolved = resolver.resolve('/custom/path/to/agy');
    expect(resolved).toBe('/custom/path/to/agy');
  });

  it('caches the resolved path on subsequent calls', () => {
    mockFsOps.existsSync.mockReturnValue(true);
    mockFsOps.statSync.mockReturnValue({ isFile: () => true });
    mockFsOps.accessSync.mockReturnValue(undefined);

    const first = resolver.resolve('/custom/path/to/agy');
    const second = resolver.resolve();
    expect(second).toBe(first);
  });

  it('clears cache when clearCache is called', () => {
    mockFsOps.existsSync.mockReturnValue(true);
    mockFsOps.statSync.mockReturnValue({ isFile: () => true });
    mockFsOps.accessSync.mockReturnValue(undefined);

    resolver.resolve('/custom/path/to/agy');
    resolver.clearCache();

    mockFsOps.existsSync.mockReturnValue(false);
    const resolved = resolver.resolve('/nonexistent/path');
    expect(resolved).toBeNull();
  });

  it('does not silently fall back to cached path when an explicit configuredPath is invalid', () => {
    mockFsOps.existsSync.mockImplementation((p) => p === defaultUsrLocalCandidate);
    mockFsOps.statSync.mockReturnValue({ isFile: () => true });
    mockFsOps.accessSync.mockReturnValue(undefined);

    // First auto-detect caches default candidate
    expect(resolver.resolve('')).toBe(defaultUsrLocalCandidate);

    // User sets an invalid custom path: must return null instead of stale cached binary
    expect(resolver.resolve('/wrong/path/agy')).toBeNull();
  });

  it('returns to auto-detection after clearing cache when custom path is emptied', () => {
    mockFsOps.existsSync.mockImplementation(
      (p) => p === '/custom/old/agy' || p === defaultUsrLocalCandidate,
    );
    mockFsOps.statSync.mockReturnValue({ isFile: () => true });
    mockFsOps.accessSync.mockReturnValue(undefined);

    expect(resolver.resolve('/custom/old/agy')).toBe('/custom/old/agy');

    resolver.clearCache();
    expect(resolver.resolve('')).toBe(defaultUsrLocalCandidate);
  });

  describe('failed lookup caching', () => {
    const failFs = () => {
      mockFsOps.existsSync.mockReturnValue(false);
      mockFsOps.statSync.mockReturnValue({ isFile: () => false });
      mockFsOps.accessSync.mockImplementation(() => {
        throw new Error('not executable');
      });
    };

    const stubExecSync = () => {
      const cp = require('child_process');
      const real = cp.execSync;
      const state = { count: 0 };
      cp.execSync = () => {
        state.count += 1;
        const err: any = new Error('not found');
        err.status = 1;
        throw err;
      };
      return { state, restore: () => { cp.execSync = real; } };
    };

    it('does not repeat the synchronous which fallback on every call', () => {
      failFs();
      const stub = stubExecSync();
      try {
        for (let i = 0; i < 5; i++) {
          expect(resolver.resolve()).toBeNull();
        }
      } finally {
        stub.restore();
      }

      // First call performs the lookup; the rest are served from the
      // not-found cache instead of blocking the UI thread again.
      expect(stub.state.count).toBe(1);
    });

    it('retries the lookup after clearCache', () => {
      failFs();
      const stub = stubExecSync();
      try {
        resolver.resolve();
        resolver.clearCache();
        resolver.resolve();
      } finally {
        stub.restore();
      }

      expect(stub.state.count).toBe(2);
    });

    it('lets a configured path short-circuit a cached miss', () => {
      failFs();
      const stub = stubExecSync();
      try {
        expect(resolver.resolve()).toBeNull();

        mockFsOps.existsSync.mockReturnValue(true);
        mockFsOps.statSync.mockReturnValue({ isFile: () => true });
        mockFsOps.accessSync.mockReturnValue(undefined);

        expect(resolver.resolve('/now/installed/agy')).toBe('/now/installed/agy');
      } finally {
        stub.restore();
      }
    });
  });

  describe('parseAgyModelsOutput', () => {
    it('parses tab-separated model lines and ignores blanks, status lines, and duplicates', () => {
      const sample = [
        'Fetching available models...',
        '',
        'gemini-4-neon-high\tGemini Neon (High)',
        'gemini-4-neon-high\tDuplicate Label',
        'claude-sonnet-5-5-high\tClaude Sonnet 5.5 (High)',
        'invalid line without tab',
        'id with spaces\tShould Skip',
        'gemini-pro-orchestrator\t',
      ].join('\n');

      expect(parseAgyModelsOutput(sample)).toEqual([
        { id: 'gemini-4-neon-high', label: 'Gemini Neon (High)' },
        { id: 'claude-sonnet-5-5-high', label: 'Claude Sonnet 5.5 (High)' },
        { id: 'gemini-pro-orchestrator', label: 'gemini-pro-orchestrator' },
      ]);
    });
  });

  describe('listModels', () => {
    it('returns parsed models when agy models succeeds', async () => {
      const mockExecFile: jest.MockedFunction<ExecFileRunner> = jest.fn((_file, _args, _opts, cb) => {
        cb(
          null,
          'gemini-4-neon-high\tGemini Neon (High)\nclaude-sonnet-5-5-high\tClaude Sonnet 5.5 (High)\n',
          'Fetching available models...\n',
        );
      });
      const testResolver = new AgyResolver(mockFsOps, mockExecFile);

      const res = await testResolver.listModels('/bin/agy', 'http://127.0.0.1:7897');
      expect(res.success).toBe(true);
      expect(res.models).toEqual([
        { id: 'gemini-4-neon-high', label: 'Gemini Neon (High)' },
        { id: 'claude-sonnet-5-5-high', label: 'Claude Sonnet 5.5 (High)' },
      ]);
      expect(mockExecFile).toHaveBeenCalledTimes(1);
      expect(mockExecFile.mock.calls[0][2].env?.HTTP_PROXY).toBe('http://127.0.0.1:7897');
    });

    it('returns error when execFile fails or stdout has no models', async () => {
      const mockExecFile: jest.MockedFunction<ExecFileRunner> = jest
        .fn()
        .mockImplementationOnce((_file, _args, _opts, cb) => {
          cb(new Error('spawn failed'), '', '');
        })
        .mockImplementationOnce((_file, _args, _opts, cb) => {
          cb(null, '', 'Not logged in');
        });
      const testResolver = new AgyResolver(mockFsOps, mockExecFile);

      const failRes = await testResolver.listModels('/bin/agy');
      expect(failRes).toEqual({ success: false, models: [], error: 'spawn failed' });

      const emptyRes = await testResolver.listModels('/bin/agy');
      expect(emptyRes).toEqual({ success: false, models: [], error: 'Not logged in' });
    });
  });
});

import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';
import { setCsrfToken } from '../lib/api/client';

configure({ asyncUtilTimeout: 10000 });

afterEach(() => {
  cleanup();
  setCsrfToken(null);
});

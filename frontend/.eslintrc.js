module.exports = {
  env: {
    browser: true,
    es2021: true,
    node: true, // enables use of `process.env`
  },
  extends: [
    'react-app',
    'eslint:recommended',
    'plugin:react/recommended',
  ],
  settings: {
    react: {
      version: "detect",
    },
  },
  parserOptions: {
    ecmaFeatures: {
      jsx: true,
    },
    ecmaVersion: 12,
    sourceType: 'module',
  },
  plugins: ['react'],
  rules: {
    "react/react-in-jsx-scope": "off",  // turn off outdated rule
    "react/prop-types": "off"
  },
};

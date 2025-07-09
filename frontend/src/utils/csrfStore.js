let csrfToken = null;

export const getCsrfToken = () => csrfToken;

export const setCsrfToken = (token) => {
  csrfToken = token;
};
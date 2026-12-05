import React, { createContext, useContext, useState, useEffect } from 'react';

const getCurrentFullPath = () =>
  window.location.pathname + window.location.search + window.location.hash;

const RouterContext = createContext({
  path: getCurrentFullPath(),
  navigate: () => {}
});

export const Router = ({ children }) => {
  const [path, setPath] = useState(getCurrentFullPath());

  useEffect(() => {
    const handlePopState = () => {
      setPath(getCurrentFullPath());
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = (to, options = {}) => {
    if (options.replace) {
      window.history.replaceState({}, '', to);
    } else {
      window.history.pushState({}, '', to);
    }
    setPath(to);

    const hashIndex = (to || '').indexOf('#');
    if (hashIndex !== -1) {
      const targetId = to.slice(hashIndex + 1);
      setTimeout(() => {
        const el = document.getElementById(targetId);
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 60);
    } else {
      window.scrollTo(0, 0);
    }
  };

  return (
    <RouterContext.Provider value={{ path, navigate }}>
      {children}
    </RouterContext.Provider>
  );
};

export const useNavigate = () => {
  const { navigate } = useContext(RouterContext);
  return navigate;
};

export const useLocation = () => {
  const { path } = useContext(RouterContext);
  const [withoutHash, hash] = (path || '').split('#');
  const [pathname, search] = (withoutHash || '').split('?');
  return {
    pathname: pathname || '/',
    search: search ? `?${search}` : '',
    hash: hash ? `#${hash}` : ''
  };
};

export const Link = ({ to, children, className = '', ...props }) => {
  const { navigate } = useContext(RouterContext);

  const handleClick = (e) => {
    if (props.onClick) props.onClick(e);
    if (!e.defaultPrevented && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      e.preventDefault();
      navigate(to);
    }
  };

  return (
    <a href={to} onClick={handleClick} className={className} {...props}>
      {children}
    </a>
  );
};

const ParamsContext = createContext({});

export const useParams = () => useContext(ParamsContext);

function matchRoute(routePath, currentPath) {
  if (!routePath) return { matched: false, params: {} };
  if (routePath === '*') return { matched: true, params: {} };

  const cleanCurrentPath = (currentPath || '').split('#')[0].split('?')[0].replace(/\/+$/, '') || '/';
  const cleanRoutePath = routePath.split('#')[0].split('?')[0].replace(/\/+$/, '') || '/';

  if (cleanRoutePath === cleanCurrentPath) return { matched: true, params: {} };
  if (!cleanRoutePath.includes(':')) return { matched: false, params: {} };

  const routeParts = cleanRoutePath.split('/').filter(Boolean);
  const currentParts = cleanCurrentPath.split('/').filter(Boolean);
  if (routeParts.length !== currentParts.length) return { matched: false, params: {} };

  const params = {};
  for (let i = 0; i < routeParts.length; i++) {
    if (routeParts[i].startsWith(':')) {
      params[routeParts[i].slice(1)] = decodeURIComponent(currentParts[i]);
    } else if (routeParts[i] !== currentParts[i]) {
      return { matched: false, params: {} };
    }
  }
  return { matched: true, params };
}

export const Routes = ({ children }) => {
  const { path } = useContext(RouterContext);

  let matchedChild = null;
  let matchedParams = {};

  React.Children.forEach(children, (child) => {
    if (!matchedChild && React.isValidElement(child)) {
      const routePath = child.props.path;
      const result = matchRoute(routePath, path);
      if (result.matched) {
        matchedChild = child;
        matchedParams = result.params;
      }
    }
  });

  if (!matchedChild) return null;

  return (
    <ParamsContext.Provider value={matchedParams}>
      {matchedChild}
    </ParamsContext.Provider>
  );
};

export const Route = ({ element }) => {
  return element;
};

import React, { createContext, useContext, useState, useEffect } from 'react';

const RouterContext = createContext({
  path: window.location.pathname,
  navigate: () => {}
});

export const Router = ({ children }) => {
  const [path, setPath] = useState(window.location.pathname);

  useEffect(() => {
    const handlePopState = () => {
      setPath(window.location.pathname);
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
    window.scrollTo(0, 0);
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
  return { pathname: path };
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

export const Routes = ({ children }) => {
  const { path } = useContext(RouterContext);

  let matchedChild = null;
  React.Children.forEach(children, (child) => {
    if (!matchedChild && React.isValidElement(child)) {
      const routePath = child.props.path;
      if (routePath === '*' || routePath === path) {
        matchedChild = child;
      }
    }
  });

  return matchedChild;
};

export const Route = ({ element }) => {
  return element;
};

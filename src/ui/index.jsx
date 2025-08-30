const Section = ({ title, children }) => (
    <div className="w-full max-w-3xl mx-auto my-6 p-6 rounded-2xl shadow bg-white">
      <h2 className="text-xl font-semibold mb-4">{title}</h2>
      {children}
    </div>
  );
  
  const Row = ({ children, className = "" }) => (
    <div className={`grid grid-cols-1 md:grid-cols-2 gap-4 ${className}`}>{children}</div>
  );
  
  const Label = ({ htmlFor, children }) => (
    <label htmlFor={htmlFor} className="block text-sm font-medium text-gray-700 mb-1">
      {children}
    </label>
  );
  
  const Input = (props) => (
    <input
      {...props}
      className={`w-full rounded-xl border px-3 py-2 shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500 ${
        props.className || ""
      }`}
    />
  );
  
  const Button = ({ children, className = "", ...props }) => (
    <button
      {...props}
      className={`rounded-2xl px-4 py-2 shadow font-medium hover:shadow-md disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
    >
      {children}
    </button>
  );
  
  const Progress = ({ value }) => (
    <div className="w-full h-3 bg-gray-200 rounded-full overflow-hidden">
      <div
        className="h-full bg-indigo-600 transition-all"
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  );

  export {
    Button,Progress,Input,Label,Row,Section
  }
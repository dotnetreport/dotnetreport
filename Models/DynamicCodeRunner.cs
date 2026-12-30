using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using System.Data;
using System.Globalization;
using System.Reflection;
using System.Runtime.Loader;
using System.Text.RegularExpressions;

namespace ReportBuilder.Web.Models
{    
    public class DynamicCodeRunner
    {
        private static readonly Dictionary<string, Func<object>> _compiledCache = new Dictionary<string, Func<object>>();

        public static object RunCode(string code)
        {
            if (_compiledCache.TryGetValue(code, out var cached))
            {
                return cached();
            }

            string methodName = "Execute";
            string typeName = "SnippetAssembly.SnippetClass";
            string sourceCode = GenerateSnippetCode(methodName, code);
            string binPath = AppContext.BaseDirectory;
            string outputPath = Path.Combine(binPath, "DynamicAssembly.dll");

            Assembly.LoadFrom(outputPath);
            var syntaxTree = CSharpSyntaxTree.ParseText(sourceCode);

            var references = new List<MetadataReference>
            {
                MetadataReference.CreateFromFile(typeof(object).Assembly.Location),
                MetadataReference.CreateFromFile(typeof(Console).Assembly.Location),
                MetadataReference.CreateFromFile(outputPath)
            };

            var compilation = CSharpCompilation.Create(
                "DynamicSnippetAssembly",
                new[] { syntaxTree },
                references,
                new CSharpCompilationOptions(OutputKind.DynamicallyLinkedLibrary)
            );

            using var ms = new MemoryStream();
            var emitResult = compilation.Emit(ms);

            if (!emitResult.Success)
            {
                var errors = emitResult.Diagnostics
                    .Where(d => d.Severity == DiagnosticSeverity.Error)
                    .Select(d => $"Error: {d.GetMessage()}")
                    .ToList();

                return string.Join("\n", errors);
            }

            ms.Seek(0, SeekOrigin.Begin);
            var assembly = Assembly.Load(ms.ToArray());
            var method = assembly.GetType(typeName).GetMethod(methodName);
            var func = (Func<object>)Delegate.CreateDelegate(typeof(Func<object>), method);

            _compiledCache[code] = func;

            return func();
        }

        public static object CallFunction(Type compiledType, string functionName, params object[] parameters)
        {

            MethodInfo method = compiledType.GetMethod(functionName);

            if (method == null)
            {
                throw new Exception($"Method '{functionName}' not found in compiled type.");
            }

            return method.Invoke(null, parameters);  // Null because it's a static class
        }

        public static void BuildAssembly(List<CustomFunctionModel> functions)
        {
            string outputPath = Path.Combine(AppContext.BaseDirectory, "DynamicAssembly.dll");

            string sourceCode = GenerateExecutableCode(functions);
            var syntaxTree = CSharpSyntaxTree.ParseText(sourceCode);

            var references = AppDomain.CurrentDomain
                .GetAssemblies()
                .Where(a => !a.IsDynamic && !string.IsNullOrEmpty(a.Location))
                .Select(a => MetadataReference.CreateFromFile(a.Location))
                .ToList();

            var compilation = CSharpCompilation.Create(
                assemblyName: "DynamicAssembly",
                syntaxTrees: new[] { syntaxTree },
                references: references,
                options: new CSharpCompilationOptions(OutputKind.DynamicallyLinkedLibrary)
            );

            if (File.Exists(outputPath))
                File.Delete(outputPath);

            using (var fs = new FileStream(outputPath, FileMode.CreateNew, FileAccess.Write, FileShare.ReadWrite))
            {
                var emitResult = compilation.Emit(fs);

                if (!emitResult.Success)
                {
                    var errors = emitResult.Diagnostics
                        .Where(d => d.Severity == DiagnosticSeverity.Error)
                        .Select(d => d.GetMessage());

                    throw new Exception(string.Join(Environment.NewLine, errors));
                }

                fs.Flush(true);
            } 
        }


        public static object? TestFunction(List<CustomFunctionModel> functions, CustomFunctionModel function, List<string?> values)
        {
            var all = functions.Where(f => f.Id != function.Id && f.Name != function.Name).Append(function).ToList();
            var references = AppDomain.CurrentDomain
                .GetAssemblies()
                .Where(a => !a.IsDynamic && !string.IsNullOrEmpty(a.Location) && a.GetName().Name != "DynamicAssembly")
                .Select(a => MetadataReference.CreateFromFile(a.Location));
            var compilation = CSharpCompilation.Create(
                "DynamicAssembly",
                new[] { CSharpSyntaxTree.ParseText(GenerateExecutableCode(all, true)) },
                references,
                new CSharpCompilationOptions(OutputKind.DynamicallyLinkedLibrary));

            using var ms = new MemoryStream();
            var emitResult = compilation.Emit(ms);
            if (!emitResult.Success)
            {
                throw new Exception(string.Join(Environment.NewLine, emitResult.Diagnostics
                    .Where(d => d.Severity == DiagnosticSeverity.Error)
                    .Select(d =>
                    {
                        var line = d.Location.GetMappedLineSpan();
                        return (line.HasMappedPath ? $"{line.Path}, line {line.StartLinePosition.Line + 1}: " : "") + d.GetMessage();
                    })
                    .Distinct()));
            }

            ms.Position = 0;
            var context = new AssemblyLoadContext("CustomFunctionTest", isCollectible: true);
            try
            {
                var method = context.LoadFromStream(ms).GetType("DynamicAssembly.DynamicClass")!.GetMethod(function.Name)!;
                var arguments = function.Parameters.Select((p, i) => ParseTestValue(p.DataType, i < values.Count ? values[i] : null)).ToArray();
                var run = Task.Run(() => method.Invoke(null, BindingFlags.OptionalParamBinding | BindingFlags.InvokeMethod, null, arguments, CultureInfo.CurrentCulture));
                if (!run.Wait(TimeSpan.FromSeconds(10))) throw new Exception("The function did not finish within 10 seconds.");
                return run.Result;
            }
            catch (AggregateException ex) when (ex.InnerException is TargetInvocationException { InnerException: not null } target)
            {
                throw new Exception($"{target.InnerException.GetType().Name}: {target.InnerException.Message}");
            }
            catch (AggregateException ex) when (ex.InnerException != null)
            {
                throw new Exception(ex.InnerException.Message);
            }
            finally
            {
                context.Unload();
            }
        }

        private static object ParseTestValue(string dataType, string? value)
        {
            if (string.IsNullOrEmpty(value)) return Type.Missing;
            if (dataType == "string") return value;
            if (dataType == "float" && float.TryParse(value, NumberStyles.Float, CultureInfo.InvariantCulture, out var single)) return single;
            if (value.Length > 1 && value[0] == '"' && value[^1] == '"') return value[1..^1];
            if (int.TryParse(value, NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out var whole)) return whole;
            if (long.TryParse(value, NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture, out var large)) return large;
            if (double.TryParse(value, NumberStyles.AllowLeadingSign | NumberStyles.AllowDecimalPoint, CultureInfo.InvariantCulture, out var number)) return number;
            if (bool.TryParse(value, out var flag)) return flag;
            return value;
        }

        private static string GetDefaultValue(string dataType, string defaultValue)
        {
            switch (dataType)
            {
                case "int": return string.IsNullOrEmpty(defaultValue) ? "0" : defaultValue;
                case "string": return string.IsNullOrEmpty(defaultValue) ? "\"\"" : $"\"{defaultValue}\"";
                case "bool": return string.IsNullOrEmpty(defaultValue) ? "false" : defaultValue.ToLower();
                case "float": return string.IsNullOrEmpty(defaultValue) ? "0f" : defaultValue + "f";
                default: return string.IsNullOrEmpty(defaultValue) ? "null" : defaultValue;
            }
        }

        public static string GenerateFunctionCode(CustomFunctionModel model, bool trackLines = false)
        {
            string parameterList = string.Join(", ", model.Parameters.Select(p => $"{(string.IsNullOrEmpty(p.DataType) ? "object" : p.DataType)} {p.ParameterName} = {GetDefaultValue(p.DataType, p.DefaultValue)}"));

            return "        public static " + (string.IsNullOrEmpty(model.ResultDataType) ? "object" : model.ResultDataType) + " " + model.Name + "(" + parameterList + ")\n" +
                   "        {\n" +
                   (trackLines ? "#line 1 \"" + Regex.Replace(model.Name, "[\"\r\n]", "") + "\"\n" : "") +
                   "            " + model.Code + "\n" +
                   (trackLines ? "#line default\n" : "") +
                   "        }\n";
        }

        private static string GenerateSnippetCode(string methodName, string code)
        {
            string modifiedCode = PrefixFunctionCalls(code);

            var dynamicCode =
                "using System;\n" +
                "using DynamicAssembly;\n" +
                "namespace SnippetAssembly\n" +
                "{\n" +
                "    public static class SnippetClass\n" +
                "    {\n" +
                "        public static object " + methodName + "()\n" +
                "        {\n" +
                "            return " + modifiedCode + ";\n" +
                "        }\n" +
                "    }\n" +
                "}";

            return dynamicCode;
        }

        private static string PrefixFunctionCalls(string inputCode)
        {
            // Regex to detect function calls without a namespace/class prefix
            string pattern = @"(?<!\w\.)\b([a-zA-Z_][a-zA-Z0-9_]*)\s*\(";

            return Regex.Replace(inputCode, pattern, match =>
            {
                string functionName = match.Groups[1].Value;

                if (IsSystemKeyword(functionName))
                    return match.Value;

                return "DynamicClass." + match.Value;
            });
        }

        private static bool IsSystemKeyword(string word)
        {
            string[] keywords = { "if", "else", "for", "while", "return", "switch", "case", "new", "typeof", "sizeof", "true", "false" };
            return Array.Exists(keywords, keyword => keyword == word);
        }


        private static string GenerateExecutableCode(List<CustomFunctionModel> functions, bool trackLines = false)
        {
            var dynamicCode =
                "using System;\n" +
                "namespace DynamicAssembly\n" +
                "{\n" +
                "    public static class DynamicClass\n" +
                "    {\n";

            foreach (var f in functions)
            {
                dynamicCode += GenerateFunctionCode(f, trackLines);
            }

            dynamicCode +=
                "    }\n" +
                "}";
            return dynamicCode;

        }

    }
}

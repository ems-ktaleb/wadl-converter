# WADL to Postman Converter Suite

Professional tools to convert Web Application Description Language (WADL) files to Postman collections with comprehensive XSD schema support, plus C# class generation.

## 🚀 Three Converters Available

This project provides **three different converters** to suit different needs:

### 1. **Basic Converter** (`wadl-to-postman-converter.js`)

- ✅ **Fast & Simple**: Quick conversion without XSD processing
- 🎯 **Lightweight**: Minimal dependencies, smaller footprint
- 📁 **Auto-detection**: Automatically finds WADL files
- ⚡ **Reliable**: Uses proven `api-spec-converter` library
- 🎯 **Best for**: Simple WADL files without complex schemas

### 2. **Enhanced Converter** (`enhanced-wadl-converter.js`)

- 🔬 **Advanced XSD Integration**: Full schema parsing and extraction
- 📊 **Detailed Request Bodies**: Shows actual field names and data types
- 🔄 **Form-Data Support**: Generates both JSON and form-data alternatives
- 🎛️ **Recursive Schema Resolution**: Handles complex nested schemas
- 📋 **Schema Validation**: Processes thousands of schema definitions
- 🎯 **Best for**: Complex WADL files with XSD schemas and detailed API documentation

### 3. **OpenAPI to C# Converter** (`openapi-to-csharp-converter.js`)

- 🎯 **C# Class Generation**: Converts OpenAPI JSON to C# model classes
- 🔍 **Selective Type Filtering**: Include/exclude specific types
- 📁 **Organized Output**: Generates classes in subdirectories
- 🏷️ **Smart Naming**: Converts to PascalCase with proper attributes
- 📋 **Validation Attributes**: Includes Required, StringLength attributes
- 🎯 **Best for**: Generating C# DTOs from OpenAPI specifications

## 📊 Feature Comparison

| Feature                  | Basic Converter         | Enhanced Converter            |
| ------------------------ | ----------------------- | ----------------------------- |
| **Speed**                | ⚡ Fast                 | 🐌 Slower (schema processing) |
| **XSD Schema Support**   | ❌ Basic                | ✅ Full integration           |
| **Request Body Details** | ❌ Generic placeholders | ✅ Actual field names & types |
| **Form-Data Generation** | ❌ JSON only            | ✅ Both JSON & form-data      |
| **Schema References**    | ❌ Not resolved         | ✅ Fully resolved             |
| **Memory Usage**         | � Low                   | 🟡 Higher                     |
| **Dependencies**         | 💚 Minimal              | 🟡 More libraries             |
| **Complexity**           | 💚 Simple               | 🟡 Advanced                   |

## 🎯 When to Use Which?

### Use **Basic Converter** when:

- Your WADL files don't reference external XSD schemas
- You need quick conversions for testing
- You want minimal setup and dependencies
- File size and performance are priorities
- You're working with simple REST APIs

### Use **Enhanced Converter** when:

- Your WADL files reference XSD schemas (`.xsd` files)
- You need detailed request/response body structures
- You want both JSON and form-data request alternatives
- You're documenting complex enterprise APIs
- Schema accuracy is critical for your workflow

## Installation

```bash
npm install
```

## Usage

### 🚀 Quick Start

```bash
# Enhanced converter (recommended for XSD schemas)
npm start myservice.wadl

# Basic converter (fast & simple)
npm run basic myservice.wadl
```

### 🔬 Enhanced Converter (Full XSD Support)

```bash
# Basic usage
node enhanced-wadl-converter.js myservice.wadl

# With custom output
node enhanced-wadl-converter.js myservice.wadl --output my-collection.json

# With custom name
node enhanced-wadl-converter.js myservice.wadl --name "My API" --output api-collection.json

# Show help
node enhanced-wadl-converter.js --help
```

### ⚡ Basic Converter (Fast & Simple)

```bash
# Auto-detect WADL file
node wadl-to-postman-converter.js

# Specify input file
node wadl-to-postman-converter.js myapi.wadl

# Full options
node wadl-to-postman-converter.js --input myapi.wadl --output my-collection.json --name "My API Collection"

# Multiple output formats
node wadl-to-postman-converter.js myapi.wadl --format openapi --output api-spec.json

# Show help
node wadl-to-postman-converter.js --help
```

### � OpenAPI to C# Converter (C# Class Generation)

```bash
# Quick conversion (all types)
npm run csharp openapi-output.json

# Convert specific types only
node openapi-to-csharp-converter.js openapi.json --include User,Order,Product

# List available types first
node openapi-to-csharp-converter.js openapi.json --list-types

# Custom namespace and output directory
node openapi-to-csharp-converter.js openapi.json --namespace MyApp.Models --output ./src/Generated

# Exclude unwanted types
node openapi-to-csharp-converter.js openapi.json --exclude AdminUser,InternalConfig

# Show help
node openapi-to-csharp-converter.js --help
```

### 🔄 Complete Workflow Example

```bash
# 1. Convert WADL to OpenAPI
npm run enhanced myservice.wadl --format openapi

# 2. Generate C# classes from OpenAPI
npm run csharp myservice-openapi.json --include User,Order --namespace MyApp.Models
```

### Available Scripts

```bash
npm start <wadl-file>         # Run enhanced converter (with XSD support)
npm run convert               # Run basic converter with auto-detection
npm run basic <wadl-file>     # Run basic converter with specified file
npm run enhanced <wadl-file>  # Run enhanced converter explicitly
npm run csharp <openapi-file> # Generate C# classes from OpenAPI JSON
npm run help                  # Show basic converter help
npm run help:enhanced         # Show enhanced converter help
npm run help:csharp          # Show C# converter help
```

### Command Line Options

- `--input, -i <file>`: Input WADL file path (required if multiple WADL files exist)
- `--output, -o <file>`: Output file path (default: based on format)
- `--format, -f <format>`: Output format: `postman`, `openapi`, `json` (default: `postman`)
- `--name, -n <name>`: Collection/API name (default: derived from input filename)
- `--help, -h`: Show help message

### Output Formats

- **`postman`** (default): Postman Collection v2.1 JSON file for direct import into Postman
- **`openapi`**: OpenAPI 3.0 specification JSON for use with Swagger UI, code generators, etc.
- **`json`**: Raw WADL-to-JSON conversion containing the full conversion result

## Examples

### Basic Conversion

```bash
# If only one WADL file exists in the directory
npm run convert
```

### Specify Files

```bash
# Convert specific WADL file to Postman collection
node wadl-to-postman-converter.js --input your-api.wadl

# Convert to OpenAPI 3.0 specification
node wadl-to-postman-converter.js --input your-api.wadl --format openapi

# Convert to raw JSON
node wadl-to-postman-converter.js --input your-api.wadl --format json

# Custom output location and name
node wadl-to-postman-converter.js \
  --input your-api.wadl \
  --output collections/your-api-collection.json \
  --name "Your API Collection"

# All options together
node wadl-to-postman-converter.js \
  --input your-api.wadl \
  --format openapi \
  --output api-spec.json \
  --name "Your API Specification"
```

### Programmatic Usage

```javascript
const WadlToPostmanConverter = require("./wadl-to-postman-converter");

const converter = new WadlToPostmanConverter({
  verbose: true,
  timeout: 30000,
});

async function convertMyWadl() {
  try {
    // Convert to Postman collection (default)
    const postmanPath = await converter.convert(
      "myapi.wadl",
      "output.json",
      "My API Collection",
      "postman"
    );
    console.log("Collection created:", postmanPath);

    // Convert to OpenAPI specification
    const openApiPath = await converter.convert(
      "myapi.wadl",
      "api-spec.json",
      "My API",
      "openapi"
    );
    console.log("OpenAPI spec created:", openApiPath);

    // Convert to raw JSON
    const jsonPath = await converter.convert(
      "myapi.wadl",
      "wadl-data.json",
      "My API",
      "json"
    );
    console.log("JSON data created:", jsonPath);
  } catch (error) {
    console.error("Conversion failed:", error.message);
  }
}

convertMyWadl();
```

## Prerequisites

- **Node.js**: Version 14.0.0 or higher
- **WADL File**: Valid WADL file with associated XSD schema files (if required)

## Dependencies

- `api-spec-converter`: Converts WADL to OpenAPI 3.0 format
- `openapi-to-postmanv2`: Converts OpenAPI to Postman collection format

## Output

The tool generates a Postman Collection v2.1 JSON file that can be directly imported into Postman. The collection will include:

- All API endpoints defined in the WADL file
- HTTP methods (GET, POST, PUT, DELETE, etc.)
- Request/response structure
- Parameters and headers
- Organized folder structure based on resource paths

## Troubleshooting

### Common Issues

1. **File Not Found**: Ensure the WADL file path is correct and the file exists
2. **Missing XSD Dependencies**: Make sure all referenced XSD schema files are in the same directory as the WADL file
3. **Timeout Errors**: Increase the timeout value for large WADL files
4. **Invalid WADL**: Validate your WADL file syntax before conversion

### Error Messages

- `No WADL files found`: No `.wadl` files exist in the current directory
- `Multiple WADL files found`: Specify which file to convert using `--input`
- `WADL file does not exist`: Check the file path and permissions
- `Conversion timed out`: Try increasing the timeout or check for circular dependencies in the WADL

## Version History

- **1.0.0**: Initial release with professional CLI interface and programmatic API

## License

ISC License

## Support

For issues and feature requests, please check the documentation or refer to the troubleshooting guide.

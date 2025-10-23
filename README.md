# WADL to Postman Converter

A professional tool to convert Web Application Description Language (WADL) files to Postman collections through OpenAPI 3.0 intermediate format.

## Features

- ✅ **Reliable Conversion**: Uses `api-spec-converter` for robust WADL to OpenAPI conversion
- 🔧 **Command Line Interface**: Easy to use with command line arguments
- 📁 **Auto-detection**: Automatically finds WADL files in the current directory
- ⚙️ **Configurable**: Customizable output paths and collection names
- 🚀 **Reusable**: Can be used programmatically or as a CLI tool
- 📊 **Detailed Logging**: Comprehensive progress and error reporting
- ⏱️ **Timeout Protection**: Prevents hanging during conversion

## Installation

```bash
npm install
```

## Usage

### Command Line

```bash
# Basic usage - auto-detect WADL file
npm run convert

# Specify input file
node wadl-to-postman-converter.js myapi.wadl

# Full options
node wadl-to-postman-converter.js --input myapi.wadl --output my-collection.json --name "My API Collection"

# Show help
npm run help
```

### Available Scripts

```bash
npm run start      # Run the converter (same as convert)
npm run convert    # Run the converter with auto-detection
npm run help       # Show help message
```

### Command Line Options

- `--input, -i <file>`: Input WADL file path (required if multiple WADL files exist)
- `--output, -o <file>`: Output collection file path (default: `api.postman_collection.json`)
- `--name, -n <name>`: Collection name (default: derived from input filename)
- `--help, -h`: Show help message

## Examples

### Basic Conversion

```bash
# If only one WADL file exists in the directory
npm run convert
```

### Specify Files

```bash
# Convert specific WADL file
node wadl-to-postman-converter.js --input your-api.wadl

# Custom output location and name
node wadl-to-postman-converter.js \
  --input your-api.wadl \
  --output collections/your-api-collection.json \
  --name "Your API Collection"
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
    const outputPath = await converter.convert(
      "myapi.wadl",
      "output.json",
      "My API Collection"
    );
    console.log("Collection created:", outputPath);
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

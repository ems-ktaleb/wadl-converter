#!/usr/bin/env node

/**
 * WADL to Postman Collection Converter
 * 
 * A professional tool to convert Web Application Description Language (WADL) files
 * to Postman collections through OpenAPI 3.0 intermediate format.
 * 
 * Usage:
 *   node wadl-to-postman-converter.js [options]
 *   
 * Options:
 *   --input, -i     Input WADL file path (default: looks for *.wadl files)
 *   --output, -o    Output file path (default: based on format)
 *   --format, -f    Output format: postman, openapi, json (default: postman)
 *   --name, -n      Collection/API name (default: derived from input filename)
 *   --help, -h      Show this help message
 * 
 * @author WADL Converter Tool
 * @version 1.0.0
 */

const fs = require('fs');
const path = require('path');
const Converter = require('api-spec-converter');
const postmanConverter = require('openapi-to-postmanv2');

class WadlToPostmanConverter {
  constructor(options = {}) {
    this.options = {
      verbose: options.verbose !== false,
      timeout: options.timeout || 30000,
      ...options
    };
  }

  /**
   * Log message with timestamp if verbose mode is enabled
   */
  log(message, type = 'info') {
    if (!this.options.verbose) return;
    
    const timestamp = new Date().toISOString();
    const icons = { info: '�', success: '✅', error: '❌', warning: '⚠️', progress: '🔄' };
    const icon = icons[type] || icons.info;
    
    console.log(`[${timestamp}] ${icon} ${message}`);
  }

  /**
   * Find WADL files in the current directory
   */
  findWadlFiles(directory = '.') {
    const files = fs.readdirSync(directory);
    return files.filter(file => path.extname(file).toLowerCase() === '.wadl');
  }

  /**
   * Validate input file exists and is readable
   */
  validateInput(inputPath) {
    if (!fs.existsSync(inputPath)) {
      throw new Error(`WADL file does not exist: ${inputPath}`);
    }

    const stats = fs.statSync(inputPath);
    if (!stats.isFile()) {
      throw new Error(`Path is not a file: ${inputPath}`);
    }

    if (stats.size === 0) {
      throw new Error(`WADL file is empty: ${inputPath}`);
    }

    return stats;
  }

  /**
   * Convert WADL to OpenAPI 3.0 specification
   */
  async convertWadlToOpenApi(wadlPath) {
    return new Promise((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        reject(new Error(`WADL to OpenAPI conversion timed out after ${this.options.timeout}ms`));
      }, this.options.timeout);

      Converter.convert({
        from: 'wadl',
        to: 'openapi_3',
        source: wadlPath,
      }, (err, result) => {
        clearTimeout(timeoutId);
        
        if (err) {
          reject(new Error(`Failed to convert WADL to OpenAPI: ${err.message}`));
          return;
        }

        if (!result || !result.spec) {
          reject(new Error('Invalid OpenAPI result from WADL conversion'));
          return;
        }

        resolve(result);
      });
    });
  }

  /**
   * Convert OpenAPI specification to Postman collection
   */
  async convertOpenApiToPostman(openApiSpec, collectionName) {
    return new Promise((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        reject(new Error(`OpenAPI to Postman conversion timed out after ${this.options.timeout}ms`));
      }, this.options.timeout);

      // Set collection name in the OpenAPI spec
      if (collectionName && openApiSpec.spec) {
        openApiSpec.spec.info = openApiSpec.spec.info || {};
        openApiSpec.spec.info.title = collectionName;
      }

      postmanConverter.convert({ 
        type: 'json', 
        data: JSON.stringify(openApiSpec.spec) 
      }, {
        folderStrategy: 'tags',
        requestParametersResolution: 'example',
        exampleParametersResolution: 'example',
        schemaFaker: true,
        requestNameSource: 'url'
      }, (err, result) => {
        clearTimeout(timeoutId);
        
        if (err) {
          reject(new Error(`Failed to convert OpenAPI to Postman: ${err.message}`));
          return;
        }

        if (!result.result) {
          reject(new Error(`Postman conversion failed: ${result.reason || 'Unknown error'}`));
          return;
        }

        resolve(result.output[0].data);
      });
    });
  }

  /**
   * Main conversion method
   */
  async convert(inputPath, outputPath, collectionName, format = 'postman') {
    try {
      this.log('Starting WADL to Postman collection conversion...', 'progress');
      
      // Resolve and validate input path
      const resolvedInputPath = path.resolve(inputPath);
      this.log(`Input file: ${resolvedInputPath}`);
      
      const stats = this.validateInput(resolvedInputPath);
      this.log(`File size: ${(stats.size / 1024).toFixed(2)} KB`, 'success');

      // Convert WADL to OpenAPI
      this.log('Converting WADL to OpenAPI 3.0...', 'progress');
      const openApiResult = await this.convertWadlToOpenApi(resolvedInputPath);
      this.log('WADL successfully converted to OpenAPI', 'success');

      let outputData;
      let outputDescription;

      if (format === 'openapi') {
        // Output OpenAPI JSON
        outputData = openApiResult.spec;
        outputDescription = 'OpenAPI 3.0 specification';
        this.log('Preparing OpenAPI output...', 'progress');
        
      } else if (format === 'json') {
        // Output raw WADL-to-JSON conversion  
        outputData = openApiResult;
        outputDescription = 'WADL JSON representation';
        this.log('Preparing JSON output...', 'progress');
        
      } else {
        // Default: Convert OpenAPI to Postman
        this.log('Converting OpenAPI to Postman collection...', 'progress');
        const postmanCollection = await this.convertOpenApiToPostman(openApiResult, collectionName);
        this.log('OpenAPI successfully converted to Postman collection', 'success');
        
        outputData = postmanCollection;
        outputDescription = 'Postman collection';
      }

      // Write output file
      const resolvedOutputPath = path.resolve(outputPath);
      fs.writeFileSync(resolvedOutputPath, JSON.stringify(outputData, null, 2), 'utf8');
      
      this.log(`${outputDescription} saved: ${resolvedOutputPath}`, 'success');
      
      if (format === 'postman') {
        this.log(`Collection contains ${this.countRequests(outputData)} requests`, 'info');
      } else {
        this.log(`Output format: ${format}`, 'info');
      }
      
      return resolvedOutputPath;

    } catch (error) {
      this.log(`Conversion failed: ${error.message}`, 'error');
      throw error;
    }
  }

  /**
   * Count total requests in a Postman collection
   */
  countRequests(collection, count = 0) {
    if (collection.item) {
      for (const item of collection.item) {
        if (item.request) {
          count++;
        } else if (item.item) {
          count = this.countRequests(item, count);
        }
      }
    }
    return count;
  }
}

/**
 * Parse command line arguments
 */
function parseArguments() {
  const args = process.argv.slice(2);
  const options = {
    input: null,
    output: null,
    format: 'postman',
    name: null,
    help: false
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const nextArg = args[i + 1];

    switch (arg) {
      case '--input':
      case '-i':
        options.input = nextArg;
        i++;
        break;
      case '--output':
      case '-o':
        options.output = nextArg;
        i++;
        break;
      case '--format':
      case '-f':
        options.format = nextArg;
        i++;
        break;
      case '--name':
      case '-n':
        options.name = nextArg;
        i++;
        break;
      case '--help':
      case '-h':
        options.help = true;
        break;
      default:
        // If no flag provided, assume it's the input file
        if (!options.input && !arg.startsWith('-')) {
          options.input = arg;
        }
    }
  }

  return options;
}

/**
 * Show help message
 */
function showHelp() {
  console.log(`
WADL to Postman/JSON Converter

Usage:
  node wadl-to-postman-converter.js [options]

Options:
  --input, -i <file>     Input WADL file path (required)
  --output, -o <file>    Output file path (default: based on format)
  --format, -f <format>  Output format: postman, openapi, json (default: postman)
  --name, -n <name>      Collection/API name (default: derived from input filename)
  --help, -h             Show this help message

Formats:
  postman                Postman Collection v2.1 (default)
  openapi                OpenAPI 3.0 JSON specification
  json                   Raw WADL-to-JSON conversion

Examples:
  node wadl-to-postman-converter.js myapi.wadl
  node wadl-to-postman-converter.js -i myapi.wadl -o my-collection.json
  node wadl-to-postman-converter.js --input myapi.wadl --name "My API Collection"
  node wadl-to-postman-converter.js -i myapi.wadl -f openapi -o api-spec.json
  node wadl-to-postman-converter.js -i myapi.wadl -f json -o wadl-data.json
`);
}

/**
 * Main execution function
 */
async function main() {
  const options = parseArguments();

  if (options.help) {
    showHelp();
    process.exit(0);
  }

  try {
    const converter = new WadlToPostmanConverter();

    // Validate format
    const validFormats = ['postman', 'openapi', 'json'];
    if (!validFormats.includes(options.format)) {
      throw new Error(`Invalid format: ${options.format}. Valid formats are: ${validFormats.join(', ')}`);
    }

    // Auto-detect input file if not provided
    if (!options.input) {
      const wadlFiles = converter.findWadlFiles();
      if (wadlFiles.length === 0) {
        throw new Error('No WADL files found in current directory. Please specify input file with --input');
      } else if (wadlFiles.length === 1) {
        options.input = wadlFiles[0];
        converter.log(`Auto-detected WADL file: ${options.input}`, 'info');
      } else {
        throw new Error(`Multiple WADL files found: ${wadlFiles.join(', ')}. Please specify which one to use with --input`);
      }
    }

    // Set default output file based on format if not provided
    if (!options.output) {
      const baseName = path.basename(options.input, path.extname(options.input));
      switch (options.format) {
        case 'postman':
          options.output = `${baseName}.postman_collection.json`;
          break;
        case 'openapi':
          options.output = `${baseName}.openapi.json`;
          break;
        case 'json':
          options.output = `${baseName}.json`;
          break;
      }
    }

    // Generate collection/API name from filename if not provided
    if (!options.name) {
      const formatName = options.format === 'postman' ? ' Collection' : ' API';
      options.name = path.basename(options.input, path.extname(options.input)) + formatName;
    }

    // Perform conversion
    const outputPath = await converter.convert(options.input, options.output, options.name, options.format);
    
    console.log(`\n🎉 Conversion completed successfully!`);
    console.log(`📁 Output: ${outputPath}`);
    
    if (options.format === 'postman') {
      console.log(`📊 You can now import this collection into Postman.`);
    } else if (options.format === 'openapi') {
      console.log(`📊 You can use this OpenAPI specification with Swagger UI, code generators, or other tools.`);
    } else {
      console.log(`📊 JSON representation of your WADL file has been created.`);
    }

  } catch (error) {
    console.error(`\n❌ Error: ${error.message}`);
    process.exit(1);
  }
}

// Export for programmatic use
module.exports = WadlToPostmanConverter;

// Run if called directly
if (require.main === module) {
  main();
}
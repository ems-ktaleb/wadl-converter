#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

class OpenApiToCSharpConverter {
    constructor() {
        this.primitiveTypeMap = {
            'string': 'string',
            'integer': 'int',
            'number': 'decimal',
            'boolean': 'bool',
            'array': 'List',
            'object': 'object'
        };
        
        this.formatTypeMap = {
            'date-time': 'DateTime',
            'date': 'DateTime',
            'uuid': 'Guid',
            'uri': 'Uri',
            'email': 'string',
            'binary': 'byte[]',
            'byte': 'byte[]',
            'int32': 'int',
            'int64': 'long',
            'float': 'float',
            'double': 'double'
        };
    }

    convertOpenApiToCSharp(openApiPath, options = {}) {
        try {
            console.log('🔄 Loading OpenAPI JSON...');
            const openApiContent = fs.readFileSync(openApiPath, 'utf8');
            const openApiSpec = JSON.parse(openApiContent);
            
            // Create output directory
            const outputDir = options.outputDir || path.join(path.dirname(openApiPath), 'generated-csharp');
            this.ensureDirectoryExists(outputDir);
            
            // Extract schemas
            const schemas = openApiSpec.components?.schemas || {};
            console.log(`📋 Found ${Object.keys(schemas).length} schema definitions`);
            
            // Filter schemas if specific types requested
            const filteredSchemas = this.filterSchemas(schemas, options.includeTypes, options.excludeTypes);
            console.log(`✅ Processing ${Object.keys(filteredSchemas).length} filtered schemas`);
            
            // Generate C# classes
            const generatedFiles = [];
            const skippedFiles = [];
            
            for (const [schemaName, schemaDefinition] of Object.entries(filteredSchemas)) {
                // Skip simple types that don't need classes
                if (this.isSimpleType(schemaDefinition)) {
                    skippedFiles.push(schemaName);
                    console.log(`⏭️  Skipped simple type: ${schemaName} (${schemaDefinition.type})`);
                    continue;
                }
                
                const csharpClass = this.generateCSharpClass(schemaName, schemaDefinition, schemas, options);
                const fileName = `${schemaName}.cs`;
                const filePath = path.join(outputDir, fileName);
                
                fs.writeFileSync(filePath, csharpClass);
                generatedFiles.push(fileName);
                console.log(`📄 Generated: ${fileName}`);
            }
            
            // Generate summary file
            this.generateSummaryFile(outputDir, generatedFiles, skippedFiles, options);
            
            console.log(`\n🎉 Successfully generated ${generatedFiles.length} C# classes in: ${outputDir}`);
            console.log(`⏭️  Skipped ${skippedFiles.length} simple types that don't need classes`);
            return { outputDir, generatedFiles, skippedFiles };
            
        } catch (error) {
            console.error('❌ Error converting OpenAPI to C#:', error.message);
            throw error;
        }
    }

    isSimpleType(schema) {
        // Check if this is a simple type that doesn't need a class
        if (!schema) return false;
        
        // If it has properties, it's not a simple type
        if (schema.properties && Object.keys(schema.properties).length > 0) {
            return false;
        }
        
        // If it's an enum, it should be generated as a C# enum (NOT skipped)
        if (schema.enum && !schema.properties) {
            return false; // Don't skip enums - they need C# enum classes
        }
        
        // If it's just a primitive type without enum values
        if (schema.type && ['string', 'integer', 'number', 'boolean'].includes(schema.type) && !schema.properties && !schema.enum) {
            return true;
        }
        
        // If it's an array of simple types (but not enums)
        if (schema.type === 'array' && schema.items && schema.items.type && ['string', 'integer', 'number', 'boolean'].includes(schema.items.type) && !schema.items.enum) {
            return true;
        }
        
        return false;
    }

    filterSchemas(schemas, includeTypes, excludeTypes) {
        let filtered = { ...schemas };
        
        // Include only specific types if specified
        if (includeTypes && includeTypes.length > 0) {
            const included = {};
            includeTypes.forEach(type => {
                if (schemas[type]) {
                    included[type] = schemas[type];
                    // Also include referenced types
                    this.addReferencedTypes(type, schemas[type], schemas, included);
                }
            });
            filtered = included;
        }
        
        // Exclude specific types if specified
        if (excludeTypes && excludeTypes.length > 0) {
            excludeTypes.forEach(type => {
                delete filtered[type];
            });
        }
        
        return filtered;
    }

    addReferencedTypes(typeName, schema, allSchemas, includedTypes) {
        if (schema.properties) {
            Object.values(schema.properties).forEach(prop => {
                if (prop.$ref) {
                    const refType = this.extractRefType(prop.$ref);
                    if (allSchemas[refType] && !includedTypes[refType]) {
                        includedTypes[refType] = allSchemas[refType];
                        this.addReferencedTypes(refType, allSchemas[refType], allSchemas, includedTypes);
                    }
                }
                if (prop.items && prop.items.$ref) {
                    const refType = this.extractRefType(prop.items.$ref);
                    if (allSchemas[refType] && !includedTypes[refType]) {
                        includedTypes[refType] = allSchemas[refType];
                        this.addReferencedTypes(refType, allSchemas[refType], allSchemas, includedTypes);
                    }
                }
            });
        }
    }

    generateCSharpClass(className, schema, allSchemas, options) {
        const namespace = options.namespace || 'GeneratedModels';
        const usings = [
            'using System;',
            'using System.Collections.Generic;',
            'using System.ComponentModel.DataAnnotations;',
            'using Newtonsoft.Json;',
            'using Newtonsoft.Json.Converters;'
        ];

        let classContent = '';
        
        // Add file header
        classContent += usings.join('\n') + '\n\n';
        classContent += `namespace ${namespace}\n{\n`;
        
        // Check if this is an enum
        if (schema.enum && !schema.properties) {
            return this.generateEnumClass(className, schema, namespace);
        }
        
        // Add class documentation
        if (schema.description) {
            classContent += `    /// <summary>\n`;
            classContent += `    /// ${schema.description}\n`;
            classContent += `    /// </summary>\n`;
        }
        
        // Add class declaration
        classContent += `    public class ${className}\n    {\n`;
        
        // Generate properties
        if (schema.properties) {
            const properties = Object.entries(schema.properties);
            
            properties.forEach(([propName, propSchema], index) => {
                const property = this.generateProperty(propName, propSchema, schema.required || [], allSchemas, className);
                classContent += property;
                
                // Add spacing between properties except for the last one
                if (index < properties.length - 1) {
                    classContent += '\n';
                }
            });
        }
        
        // Generate nested classes for object properties
        const nestedClasses = this.generateNestedClasses(schema, className, namespace);
        if (nestedClasses) {
            classContent += nestedClasses;
        }
        
        classContent += '    }\n';
        classContent += '}\n';
        
        return classContent;
    }

    generateEnumClass(className, schema, namespace) {
        let enumContent = '';
        
        // Add class documentation
        if (schema.description) {
            enumContent += `    /// <summary>\n`;
            enumContent += `    /// ${schema.description}\n`;
            enumContent += `    /// </summary>\n`;
        }
        
        // Add enum declaration with JSON converter
        enumContent += `    [JsonConverter(typeof(StringEnumConverter))]\n`;
        enumContent += `    public enum ${className}\n    {\n`;
        
        // Generate enum values
        if (schema.enum && Array.isArray(schema.enum)) {
            const enumDescriptions = schema['x-enum-descriptions'] || {};
            
            schema.enum.forEach((value, index) => {
                let enumValue = value;
                let enumName = value;
                
                // Handle different value types
                if (typeof value === 'string') {
                    // Create a valid C# identifier from string values
                    enumName = this.toValidEnumName(value);
                } else if (typeof value === 'number') {
                    // For numeric values, create a name like Value0, Value1, etc.
                    enumName = `Value${value}`;
                }
                
                // Add documentation comment if available
                if (enumDescriptions[value]) {
                    enumContent += `        /// <summary>\n`;
                    enumContent += `        /// ${enumDescriptions[value]}\n`;
                    enumContent += `        /// </summary>\n`;
                }
                
                // Add enum member with attribute for JSON mapping
                enumContent += `        [JsonProperty("${value}")]\n`;
                
                // For string enums, don't assign explicit integer values
                // Let C# assign them automatically (0, 1, 2, etc.)
                // The JsonProperty attribute handles the actual string mapping
                if (typeof value === 'number') {
                    // For numeric enum values, use the actual number
                    enumContent += `        ${enumName} = ${value}`;
                } else {
                    // For string enum values, let C# auto-assign
                    enumContent += `        ${enumName}`;
                }
                
                // Add comma except for last item
                if (index < schema.enum.length - 1) {
                    enumContent += ',';
                }
                enumContent += '\n';
            });
        }
        
        enumContent += '    }\n';
        
        return enumContent;
    }

    toValidEnumName(value) {
        // Convert string values to valid C# enum names
        if (!value) return 'Unknown';
        
        let enumName = value.toString();
        
        // Replace invalid characters with underscores
        enumName = enumName.replace(/[^a-zA-Z0-9_]/g, '_');
        
        // Ensure it starts with a letter or underscore
        if (!/^[a-zA-Z_]/.test(enumName)) {
            enumName = `Value_${enumName}`;
        }
        
        // Convert to PascalCase
        enumName = enumName.split('_')
            .map(part => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
            .join('');
        
        return enumName || 'Unknown';
    }

    generateProperty(propName, propSchema, requiredFields, allSchemas, parentClassName) {
        const isRequired = requiredFields.includes(propName);
        const csharpType = this.getCSharpType(propSchema, allSchemas, parentClassName, propName);
        const propertyName = this.toPascalCase(propName);
        
        let property = '';
        
        // Add property documentation
        if (propSchema.description) {
            property += `        /// <summary>\n`;
            property += `        /// ${propSchema.description}\n`;
            property += `        /// </summary>\n`;
        }
        
        // Add validation attributes
        if (isRequired) {
            property += `        [Required]\n`;
        }
        
        if (propSchema.minLength || propSchema.maxLength) {
            const min = propSchema.minLength || 0;
            const max = propSchema.maxLength || 'int.MaxValue';
            property += `        [StringLength(${max}, MinimumLength = ${min})]\n`;
        }
        
        // Add JSON property attribute
        property += `        [JsonProperty("${propName}")]\n`;
        
        // Add property declaration
        const nullableIndicator = !isRequired && csharpType !== 'string' && !csharpType.startsWith('List') && !csharpType.endsWith('Type') ? '?' : '';
        property += `        public ${csharpType}${nullableIndicator} ${propertyName} { get; set; }\n`;
        
        return property;
    }

    getCSharpType(schema, allSchemas, parentClassName, propName) {
        // Handle $ref - this will resolve to the actual enum types
        if (schema.$ref) {
            return this.extractRefType(schema.$ref);
        }
        
        // Handle arrays
        if (schema.type === 'array') {
            if (schema.items) {
                const itemType = this.getCSharpType(schema.items, allSchemas, parentClassName, propName);
                return `List<${itemType}>`;
            }
            return 'List<object>';
        }
        
        // Handle nested objects - create nested class
        if (schema.type === 'object' && schema.properties && parentClassName && propName) {
            return `${this.toPascalCase(propName)}Type`;
        }
        
        // Handle format-specific types
        if (schema.format && this.formatTypeMap[schema.format]) {
            return this.formatTypeMap[schema.format];
        }
        
        // Handle inline enum (fallback - should prefer $ref when available)
        if (schema.enum) {
            // If we have a parent class and prop name, try to generate enum type name
            if (parentClassName && propName) {
                return `${this.toPascalCase(propName)}Type`;
            }
            return 'string'; // Fallback to string for inline enums
        }
        
        // Handle primitive types
        if (schema.type && this.primitiveTypeMap[schema.type]) {
            return this.primitiveTypeMap[schema.type];
        }
        
        // Default to object for complex types
        return 'object';
    }

    extractRefType(ref) {
        // Extract type name from #/components/schemas/TypeName
        return ref.split('/').pop();
    }

    generateNestedClasses(schema, parentClassName, namespace) {
        if (!schema.properties) return '';
        
        let nestedClasses = '';
        
        Object.entries(schema.properties).forEach(([propName, propSchema]) => {
            if (propSchema.type === 'object' && propSchema.properties) {
                const nestedClassName = `${this.toPascalCase(propName)}Type`;
                
                nestedClasses += '\n';
                
                // Add nested class documentation
                if (propSchema.description) {
                    nestedClasses += `    /// <summary>\n`;
                    nestedClasses += `    /// ${propSchema.description}\n`;
                    nestedClasses += `    /// </summary>\n`;
                }
                
                // Add nested class declaration
                nestedClasses += `    public class ${nestedClassName}\n    {\n`;
                
                // Generate properties for nested class
                if (propSchema.properties) {
                    const properties = Object.entries(propSchema.properties);
                    
                    if (properties.length === 0) {
                        nestedClasses += `        // No additional properties required for this request\n`;
                    } else {
                        properties.forEach(([nestedPropName, nestedPropSchema], index) => {
                            const property = this.generateNestedProperty(nestedPropName, nestedPropSchema, propSchema.required || []);
                            nestedClasses += property;
                            
                            // Add spacing between properties except for the last one
                            if (index < properties.length - 1) {
                                nestedClasses += '\n';
                            }
                        });
                    }
                }
                
                nestedClasses += '    }\n';
            }
        });
        
        return nestedClasses;
    }

    generateNestedProperty(propName, propSchema, requiredFields) {
        const isRequired = requiredFields.includes(propName);
        const csharpType = this.getSimpleCSharpType(propSchema);
        const propertyName = this.toPascalCase(propName);
        
        let property = '';
        
        // Add property documentation
        if (propSchema.description) {
            property += `        /// <summary>\n`;
            property += `        /// ${propSchema.description}\n`;
            property += `        /// </summary>\n`;
        }
        
        // Add validation attributes
        if (isRequired) {
            property += `        [Required]\n`;
        }
        
        if (propSchema.minLength || propSchema.maxLength) {
            const min = propSchema.minLength || 0;
            const max = propSchema.maxLength || 'int.MaxValue';
            property += `        [StringLength(${max}, MinimumLength = ${min})]\n`;
        }
        
        // Add enum values as comment if present
        if (propSchema.enum) {
            property += `        // Allowed values: ${propSchema.enum.join(', ')}\n`;
        }
        
        // Add JSON property attribute
        property += `        [JsonProperty("${propName}")]\n`;
        
        // Add property declaration
        const nullableIndicator = !isRequired && csharpType !== 'string' && !csharpType.startsWith('List') ? '?' : '';
        property += `        public ${csharpType}${nullableIndicator} ${propertyName} { get; set; }\n`;
        
        return property;
    }

    getSimpleCSharpType(schema) {
        // Handle arrays
        if (schema.type === 'array') {
            if (schema.items) {
                const itemType = this.getSimpleCSharpType(schema.items);
                return `List<${itemType}>`;
            }
            return 'List<object>';
        }
        
        // Handle format-specific types
        if (schema.format && this.formatTypeMap[schema.format]) {
            return this.formatTypeMap[schema.format];
        }
        
        // Handle primitive types
        if (schema.type && this.primitiveTypeMap[schema.type]) {
            return this.primitiveTypeMap[schema.type];
        }
        
        // Default to object for complex types
        return 'object';
    }

    toPascalCase(str) {
        return str.charAt(0).toUpperCase() + str.slice(1).replace(/_([a-z])/g, (match, letter) => letter.toUpperCase());
    }

    ensureDirectoryExists(dirPath) {
        if (!fs.existsSync(dirPath)) {
            fs.mkdirSync(dirPath, { recursive: true });
        }
    }

    generateSummaryFile(outputDir, generatedFiles, skippedFiles, options) {
        const summaryContent = `# Generated C# Classes

Generated on: ${new Date().toISOString()}
Source: OpenAPI specification
Total classes: ${generatedFiles.length}
Skipped simple types: ${skippedFiles ? skippedFiles.length : 0}

## Generated Files:
${generatedFiles.map(file => `- ${file}`).join('\n')}

${skippedFiles && skippedFiles.length > 0 ? `## Skipped Simple Types:
${skippedFiles.map(type => `- ${type}`).join('\n')}

` : ''}## Usage:
Add these files to your C# project and install the required NuGet packages:
- Newtonsoft.Json
- System.ComponentModel.DataAnnotations

## Namespace:
${options.namespace || 'GeneratedModels'}
`;

        fs.writeFileSync(path.join(outputDir, 'README.md'), summaryContent);
    }

    listAvailableTypes(openApiPath) {
        try {
            const openApiContent = fs.readFileSync(openApiPath, 'utf8');
            const openApiSpec = JSON.parse(openApiContent);
            const schemas = openApiSpec.components?.schemas || {};
            
            console.log('\n📋 Available Types in OpenAPI specification:');
            console.log('=' .repeat(50));
            
            Object.entries(schemas).forEach(([name, schema]) => {
                const description = schema.description ? ` - ${schema.description}` : '';
                console.log(`• ${name}${description}`);
            });
            
            console.log(`\nTotal: ${Object.keys(schemas).length} types available`);
            return Object.keys(schemas);
            
        } catch (error) {
            console.error('❌ Error reading OpenAPI file:', error.message);
            return [];
        }
    }
}

// CLI Interface
function showHelp() {
    console.log(`
🔧 OpenAPI to C# Converter

Usage: node openapi-to-csharp-converter.js <openapi-file> [options]

Options:
  --include <types>     Comma-separated list of types to include
  --exclude <types>     Comma-separated list of types to exclude  
  --namespace <name>    C# namespace for generated classes (default: GeneratedModels)
  --output <dir>        Output directory (default: ./generated-csharp)
  --list-types         List all available types in the OpenAPI file
  --help               Show this help message

Examples:
  # Convert all types
  node openapi-to-csharp-converter.js api.json

  # Convert only specific types
  node openapi-to-csharp-converter.js api.json --include User,Order,Product

  # Convert with custom namespace and output directory
  node openapi-to-csharp-converter.js api.json --namespace MyApp.Models --output ./src/Models

  # List available types
  node openapi-to-csharp-converter.js api.json --list-types

  # Exclude certain types
  node openapi-to-csharp-converter.js api.json --exclude AdminUser,InternalConfig
`);
}

// Main execution
if (require.main === module) {
    const args = process.argv.slice(2);
    
    if (args.length === 0 || args.includes('--help')) {
        showHelp();
        process.exit(0);
    }
    
    const openApiFile = args[0];
    
    if (!openApiFile) {
        console.error('❌ Please specify an OpenAPI JSON file');
        process.exit(1);
    }
    
    if (!fs.existsSync(openApiFile)) {
        console.error(`❌ File not found: ${openApiFile}`);
        process.exit(1);
    }
    
    const converter = new OpenApiToCSharpConverter();
    
    // Handle list-types option
    if (args.includes('--list-types')) {
        converter.listAvailableTypes(openApiFile);
        process.exit(0);
    }
    
    // Parse options
    const options = {};
    
    const includeIndex = args.indexOf('--include');
    if (includeIndex !== -1 && args[includeIndex + 1]) {
        options.includeTypes = args[includeIndex + 1].split(',').map(s => s.trim());
    }
    
    const excludeIndex = args.indexOf('--exclude');
    if (excludeIndex !== -1 && args[excludeIndex + 1]) {
        options.excludeTypes = args[excludeIndex + 1].split(',').map(s => s.trim());
    }
    
    const namespaceIndex = args.indexOf('--namespace');
    if (namespaceIndex !== -1 && args[namespaceIndex + 1]) {
        options.namespace = args[namespaceIndex + 1];
    }
    
    const outputIndex = args.indexOf('--output');
    if (outputIndex !== -1 && args[outputIndex + 1]) {
        options.outputDir = args[outputIndex + 1];
    }
    
    // Convert
    try {
        converter.convertOpenApiToCSharp(openApiFile, options);
    } catch (error) {
        console.error('❌ Conversion failed:', error.message);
        process.exit(1);
    }
}

module.exports = OpenApiToCSharpConverter;
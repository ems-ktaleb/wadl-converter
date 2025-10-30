#!/usr/bin/env node

/**
 * Enhanced WADL to OpenAPI Converter with XSD Schema Integration
 * 
 * This prototype explores using fast-xml-parser and xsd-schema-validator 
 * to better extract and utilize XSD schema definitions from WADL files.
 * 
 * @author Enhanced WADL Converter
 * @version 2.0.0-prototype
 */

const fs = require('fs');
const path = require('path');
const { XMLParser, XMLBuilder } = require('fast-xml-parser');
const Converter = require('api-spec-converter');
const postmanConverter = require('openapi-to-postmanv2');

class EnhancedWadlConverter {
  constructor(options = {}) {
    this.options = {
      verbose: options.verbose !== false,
      timeout: options.timeout || 30000,
      parseXSD: options.parseXSD !== false,
      ...options
    };

    // Enhanced XML parser configuration
    this.xmlParserOptions = {
      ignoreAttributes: false,
      attributeNamePrefix: "@_",
      textNodeName: "#text",
      parseAttributeValue: true,
      parseTagValue: true,
      trimValues: true,
      parseTrueNumberOnly: false,
      arrayMode: false,
      alwaysCreateTextNode: false,
      ignoreNameSpace: false,
      removeNSPrefix: false,
      allowBooleanAttributes: true,
      parseNodeValue: true,
      parseAttributeValue: true,
      trimValues: true
    };

    this.parser = new XMLParser(this.xmlParserOptions);
  }

  log(message, type = 'info') {
    if (!this.options.verbose) return;
    
    const timestamp = new Date().toISOString();
    const icons = { info: 'ℹ️', success: '✅', error: '❌', warning: '⚠️', progress: '🔄', schema: '📋' };
    const icon = icons[type] || icons.info;
    
    console.log(`[${timestamp}] ${icon} ${message}`);
  }

  /**
   * Parse WADL file and extract detailed structure
   */
  async parseWadlFile(wadlPath) {
    this.log('Parsing WADL file with enhanced XML parser...', 'progress');
    
    const wadlContent = fs.readFileSync(wadlPath, 'utf8');
    const wadlObj = this.parser.parse(wadlContent);
    
    this.log(`WADL parsed successfully. Root elements: ${Object.keys(wadlObj).join(', ')}`, 'success');
    
    return {
      content: wadlContent,
      parsed: wadlObj,
      path: wadlPath
    };
  }

  /**
   * Extract XSD schema references from WADL
   */
  extractSchemaReferences(wadlObj) {
    this.log('Extracting XSD schema references...', 'schema');
    
    const references = [];
    
    // Navigate WADL structure to find schema imports/includes
    const findSchemaRefs = (obj, path = '') => {
      if (typeof obj !== 'object' || obj === null) return;
      
      Object.keys(obj).forEach(key => {
        const currentPath = path ? `${path}.${key}` : key;
        const value = obj[key];
        
        // Look for schema-related elements
        if (key.includes('schema') || key.includes('import') || key.includes('include')) {
          if (typeof value === 'object' && value['@_schemaLocation']) {
            references.push({
              type: 'schemaLocation',
              location: value['@_schemaLocation'],
              namespace: value['@_namespace'] || null,
              path: currentPath
            });
          }
        }
        
        // Look for XSD file references in attributes
        if (typeof value === 'string' && value.endsWith('.xsd')) {
          references.push({
            type: 'xsdFile',
            location: value,
            path: currentPath
          });
        }
        
        // Recurse into nested objects
        if (typeof value === 'object') {
          findSchemaRefs(value, currentPath);
        }
      });
    };
    
    findSchemaRefs(wadlObj);
    
    this.log(`Found ${references.length} schema references`, 'schema');
    references.forEach(ref => {
      this.log(`  - ${ref.type}: ${ref.location} (at ${ref.path})`, 'info');
    });
    
    return references;
  }

  /**
   * Parse XSD schema file if it exists
   */
  async parseXsdFile(xsdPath, wadlDir) {
    const fullXsdPath = path.resolve(wadlDir, xsdPath);
    
    if (!fs.existsSync(fullXsdPath)) {
      this.log(`XSD file not found: ${fullXsdPath}`, 'warning');
      return null;
    }

    this.log(`Parsing XSD file: ${fullXsdPath}`, 'schema');
    
    try {
      const xsdContent = fs.readFileSync(fullXsdPath, 'utf8');
      const xsdObj = this.parser.parse(xsdContent);
      
      const stats = fs.statSync(fullXsdPath);
      this.log(`XSD parsed successfully. Size: ${(stats.size / 1024).toFixed(2)} KB`, 'success');
      
      return {
        content: xsdContent,
        parsed: xsdObj,
        path: fullXsdPath,
        fileName: path.basename(fullXsdPath)
      };
    } catch (error) {
      this.log(`Error parsing XSD file: ${error.message}`, 'error');
      return null;
    }
  }

  /**
   * Extract schema definitions from XSD
   */
  extractSchemaDefinitions(xsdObj) {
    if (!xsdObj) return {};

    this.log('Extracting schema definitions from XSD...', 'schema');
    
    const definitions = {
      complexTypes: {},
      simpleTypes: {},
      elements: {},
      groups: {}
    };
    
    const extractFromSchema = (schemaNode) => {
      if (!schemaNode) return;
      
      // Extract complex types
      if (schemaNode.complexType) {
        const complexTypes = Array.isArray(schemaNode.complexType) 
          ? schemaNode.complexType 
          : [schemaNode.complexType];
          
        complexTypes.forEach(type => {
          if (type['@_name']) {
            definitions.complexTypes[type['@_name']] = type;
          }
        });
      }
      
      // Extract simple types
      if (schemaNode.simpleType) {
        const simpleTypes = Array.isArray(schemaNode.simpleType) 
          ? schemaNode.simpleType 
          : [schemaNode.simpleType];
          
        simpleTypes.forEach(type => {
          if (type['@_name']) {
            definitions.simpleTypes[type['@_name']] = type;
          }
        });
      }
      
      // Extract elements
      if (schemaNode.element) {
        const elements = Array.isArray(schemaNode.element) 
          ? schemaNode.element 
          : [schemaNode.element];
          
        elements.forEach(element => {
          if (element['@_name']) {
            definitions.elements[element['@_name']] = element;
          }
        });
      }
      
      // Extract groups
      if (schemaNode.group) {
        const groups = Array.isArray(schemaNode.group) 
          ? schemaNode.group 
          : [schemaNode.group];
          
        groups.forEach(group => {
          if (group['@_name']) {
            definitions.groups[group['@_name']] = group;
          }
        });
      }
    };
    
    // Navigate XSD structure to find schema definitions
    const findSchemaNodes = (obj) => {
      if (typeof obj !== 'object' || obj === null) return;
      
      Object.keys(obj).forEach(key => {
        if (key.includes('schema') || key === 'xs:schema' || key === 'schema') {
          extractFromSchema(obj[key]);
        } else if (typeof obj[key] === 'object') {
          findSchemaNodes(obj[key]);
        }
      });
    };
    
    findSchemaNodes(xsdObj);
    
    const totalDefs = Object.keys(definitions.complexTypes).length + 
                     Object.keys(definitions.simpleTypes).length + 
                     Object.keys(definitions.elements).length +
                     Object.keys(definitions.groups).length;
    
    this.log(`Extracted ${totalDefs} schema definitions:`, 'schema');
    this.log(`  - Complex Types: ${Object.keys(definitions.complexTypes).length}`, 'info');
    this.log(`  - Simple Types: ${Object.keys(definitions.simpleTypes).length}`, 'info');
    this.log(`  - Elements: ${Object.keys(definitions.elements).length}`, 'info');
    this.log(`  - Groups: ${Object.keys(definitions.groups).length}`, 'info');
    
    return definitions;
  }

  /**
   * Convert XSD schema definition to OpenAPI schema
   */
  convertXsdToOpenApiSchema(xsdDefinitions) {
    this.log('Converting XSD definitions to OpenAPI schemas...', 'schema');
    
    // Store current definitions for type resolution
    this.currentXsdDefinitions = xsdDefinitions;
    
    const openApiSchemas = {};
    
    // Convert complex types
    Object.entries(xsdDefinitions.complexTypes).forEach(([name, definition]) => {
      openApiSchemas[name] = this.convertComplexTypeToOpenApi(definition);
    });
    
    // Convert simple types
    Object.entries(xsdDefinitions.simpleTypes).forEach(([name, definition]) => {
      openApiSchemas[name] = this.convertSimpleTypeToOpenApi(definition);
    });
    
    // Convert elements
    Object.entries(xsdDefinitions.elements).forEach(([name, definition]) => {
      openApiSchemas[`${name}Element`] = this.convertElementToOpenApi(definition);
    });
    
    this.log(`Converted ${Object.keys(openApiSchemas).length} schemas to OpenAPI format`, 'success');
    
    return openApiSchemas;
  }

  /**
   * Convert XSD complex type to OpenAPI schema
   */
  convertComplexTypeToOpenApi(complexType, visited = new Set()) {
    const schema = {
      type: 'object',
      properties: {}
    };
    

    
    // Handle complexContent with extension
    if (complexType.complexContent && complexType.complexContent.extension) {
      const extension = complexType.complexContent.extension;
      
      // Process sequence in extension
      if (extension.sequence) {
        this.processSequenceElements(extension.sequence, schema);
      }
      
      // Handle base type extension (could add more properties from base)
      if (extension['@_base']) {
        // Note: We could resolve base types here if needed
        schema.description = `Extends ${extension['@_base']}`;
      }
    }
    // Handle direct sequence elements
    else if (complexType.sequence) {
      this.processSequenceElements(complexType.sequence, schema);
    }
    // Handle choice elements
    else if (complexType.choice && complexType.choice.element) {
      this.processChoiceElements(complexType.choice, schema);
    }
    // Handle group references
    else if (complexType.group) {
      this.processGroupReference(complexType.group, schema);
    }
    
    return schema;
  }

  /**
   * Process sequence elements and add to schema
   */
  processSequenceElements(sequence, schema) {
    // Handle group references in sequence
    if (sequence.group) {
      const groups = Array.isArray(sequence.group) ? sequence.group : [sequence.group];
      groups.forEach(group => {
        this.processGroupReference(group, schema);
      });
    }
    
    // Handle choice elements in sequence
    if (sequence.choice) {
      const choices = Array.isArray(sequence.choice) ? sequence.choice : [sequence.choice];
      choices.forEach(choice => {
        this.processChoiceElements(choice, schema);
      });
    }
    
    // Handle elements in sequence
    if (sequence.element) {
      const elements = Array.isArray(sequence.element) 
        ? sequence.element 
        : [sequence.element];
        
      elements.forEach(element => {
      const propName = element['@_name'] || element['@_ref'];
      if (propName) {
        // Handle element references (like ref="vsi:Status")
        let elementName = propName;
        if (propName.includes(':')) {
          elementName = propName.split(':')[1];
        }
        
        const elementType = element['@_type'];
        let propertySchema;
        
        // Handle arrays (maxOccurs > 1 or "unbounded")
        if (element['@_maxOccurs'] && 
           (element['@_maxOccurs'] === 'unbounded' || parseInt(element['@_maxOccurs']) > 1)) {
          propertySchema = {
            type: 'array',
            items: this.resolveTypeReference(elementType)
          };
        } else {
          propertySchema = this.resolveTypeReference(elementType);
        }
        
        if (element['@_documentation']) {
          propertySchema.description = element['@_documentation'];
        }
        
        // Add example values and better descriptions based on type
        if (propertySchema.type === 'integer') {
          propertySchema.example = 0;
          propertySchema.description = `${propertySchema.description || ''} (integer)`.trim();
        } else if (propertySchema.type === 'string') {
          propertySchema.example = `${elementName.toLowerCase()}_value`;
          propertySchema.description = `${propertySchema.description || ''} (string)`.trim();
        } else if (propertySchema.type === 'array') {
          propertySchema.description = `${propertySchema.description || ''} (array)`.trim();
        }
        
        schema.properties[elementName] = propertySchema;
        
        // Handle minOccurs/maxOccurs
        if (element['@_minOccurs'] !== '0' && element['@_minOccurs'] !== 0) {
          if (!schema.required) schema.required = [];
          schema.required.push(elementName);
        }
      }
      });
    }
  }

  /**
   * Resolve type reference to either a primitive type or a complex object schema
   */
  resolveTypeReference(typeRef, visited = new Set()) {
    if (!typeRef) {
      return { type: 'string' };
    }
    
    // Handle primitive types
    const primitiveType = this.mapXsdTypeToOpenApi(typeRef);
    if (primitiveType !== 'string' || !typeRef.includes(':')) {
      return { type: primitiveType };
    }
    
    // Extract type name (remove namespace prefix)
    const typeName = typeRef.includes(':') ? typeRef.split(':')[1] : typeRef;
    
    // Prevent infinite recursion
    if (visited.has(typeName)) {
      return { type: 'object', description: `Circular reference to ${typeName}` };
    }
    
    // Check if we have this type in our definitions
    if (this.currentXsdDefinitions) {
      // Look for complex type
      if (this.currentXsdDefinitions.complexTypes[typeName]) {
        visited.add(typeName);
        const resolvedSchema = this.convertComplexTypeToOpenApi(this.currentXsdDefinitions.complexTypes[typeName], visited);
        visited.delete(typeName);
        return resolvedSchema;
      }
      
      // Look for simple type
      if (this.currentXsdDefinitions.simpleTypes[typeName]) {
        const simpleTypeDef = this.currentXsdDefinitions.simpleTypes[typeName];
        // If it's an enum type, return a reference instead of inline definition
        if (simpleTypeDef.restriction && simpleTypeDef.restriction.enumeration) {
          return { $ref: `#/components/schemas/${typeName}` };
        }
        return this.convertSimpleTypeToOpenApi(simpleTypeDef);
      }
      
      // Look for element
      if (this.currentXsdDefinitions.elements[typeName]) {
        return this.convertElementToOpenApi(this.currentXsdDefinitions.elements[typeName]);
      }
    }
    
    // If not found, return as reference to be resolved later
    return { $ref: `#/components/schemas/${typeName}` };
  }

  /**
   * Process choice elements and add to schema
   */
  processChoiceElements(choice, schema) {
    if (!choice.element) return;
    
    const elements = Array.isArray(choice.element) 
      ? choice.element 
      : [choice.element];
      
    // For choice, we add all possible elements but make them optional
    elements.forEach(element => {
      const propName = element['@_name'] || element['@_ref'];
      if (propName) {
        let elementName = propName;
        if (propName.includes(':')) {
          elementName = propName.split(':')[1];
        }
        
        const elementType = element['@_type'];
        let propertySchema;
        
        // Simple type mapping to avoid infinite recursion in choices
        if (elementType) {
          const primitiveType = this.mapXsdTypeToOpenApi(elementType);
          if (primitiveType === 'integer') {
            propertySchema = { type: 'integer', example: 0, description: '(integer)' };
          } else if (primitiveType === 'number') {
            propertySchema = { type: 'number', example: 0, description: '(number)' };
          } else if (primitiveType === 'boolean') {
            propertySchema = { type: 'boolean', example: true, description: '(boolean)' };
          } else {
            propertySchema = { type: 'string', example: `${elementName.toLowerCase()}_value`, description: '(string)' };
          }
        } else {
          // For element references, create a simple reference
          propertySchema = { type: 'string', example: `${elementName.toLowerCase()}_value`, description: '(string)' };
        }
        
        if (element['@_documentation']) {
          propertySchema.description = element['@_documentation'];
        }
        
        schema.properties[elementName] = propertySchema;
        
        // Choice elements are optional by nature (you choose one OR another, not both)
        // Don't add to required array unless specifically marked as required
        if (element['@_minOccurs'] && element['@_minOccurs'] !== '0' && element['@_minOccurs'] !== 0) {
          if (!schema.required) schema.required = [];
          schema.required.push(elementName);
        }
      }
    });
  }

  /**
   * Process group references and add to schema
   */
  processGroupReference(group, schema) {
    // Check if the group reference itself is optional
    const groupIsOptional = group['@_minOccurs'] === '0' || group['@_minOccurs'] === 0;
    
    // Handle group reference
    if (group['@_ref']) {
      const groupRef = group['@_ref'];
      let groupName = groupRef.includes(':') ? groupRef.split(':')[1] : groupRef;
      
      // Look up group definition
      if (this.currentXsdDefinitions && this.currentXsdDefinitions.groups[groupName]) {
        const groupDef = this.currentXsdDefinitions.groups[groupName];
        console.log(`Processing group reference: ${groupName} (optional: ${groupIsOptional})`);
        
        // Create a temporary schema to collect group elements
        let tempSchema = { properties: {}, required: [] };
        
        // Process group contents (sequence, choice, etc.)
        if (groupDef.sequence) {
          this.processSequenceElements(groupDef.sequence, tempSchema);
        } else if (groupDef.choice) {
          this.processChoiceElements(groupDef.choice, tempSchema);
        } else if (groupDef.all) {
          // Handle 'all' groups similarly to sequence
          this.processSequenceElements(groupDef.all, tempSchema);
        }
        
        // If the group reference is optional, make all elements optional
        if (groupIsOptional && tempSchema.required) {
          console.log(`Making all elements in group ${groupName} optional due to minOccurs="0"`);
          tempSchema.required = [];
        }
        
        // Merge temp schema into main schema
        Object.assign(schema.properties, tempSchema.properties);
        if (tempSchema.required && tempSchema.required.length > 0) {
          if (!schema.required) schema.required = [];
          schema.required.push(...tempSchema.required);
        }
      } else {
        console.warn(`Group definition not found: ${groupName}`);
        // Add placeholder property to indicate missing group
        schema.properties[`${groupName}Group`] = {
          type: 'object',
          description: `Group reference: ${groupRef} (definition not found)`
        };
      }
    }
    // Handle inline group definition (less common)
    else if (group.sequence) {
      this.processSequenceElements(group.sequence, schema);
    } else if (group.choice) {
      this.processChoiceElements(group.choice, schema);
    }
  }

  /**
   * Convert XSD simple type to OpenAPI schema
   */
  convertSimpleTypeToOpenApi(simpleType) {
    const schema = {
      type: 'string' // Default
    };
    
    // Extract documentation from annotations
    if (simpleType.annotation && simpleType.annotation.documentation) {
      const docs = Array.isArray(simpleType.annotation.documentation) 
        ? simpleType.annotation.documentation 
        : [simpleType.annotation.documentation];
      
      // Store enum documentation for later use
      const enumDocs = {};
      docs.forEach(doc => {
        const docText = typeof doc === 'string' ? doc : doc['#text'] || doc;
        // Parse documentation like 'A="Asia Pacific (AP)"'
        const match = docText.match(/^([^=]+)="([^"]+)"/);
        if (match) {
          enumDocs[match[1]] = match[2];
        }
      });
      
      if (Object.keys(enumDocs).length > 0) {
        schema['x-enum-descriptions'] = enumDocs;
      }
    }
    
    // Handle restrictions
    if (simpleType.restriction) {
      const restriction = simpleType.restriction;
      const baseType = restriction['@_base'];
      
      schema.type = this.mapXsdTypeToOpenApi(baseType);
      
      // Handle enumerations
      if (restriction.enumeration) {
        const enums = Array.isArray(restriction.enumeration) 
          ? restriction.enumeration 
          : [restriction.enumeration];
        schema.enum = enums.map(e => e['@_value']);
      }
      
      // Handle patterns
      if (restriction.pattern) {
        schema.pattern = restriction.pattern['@_value'];
      }
    }
    
    return schema;
  }

  /**
   * Convert XSD element to OpenAPI schema
   */
  convertElementToOpenApi(element) {
    return {
      type: this.mapXsdTypeToOpenApi(element['@_type'] || 'string'),
      description: element['@_documentation'] || undefined
    };
  }

  /**
   * Map XSD types to OpenAPI types
   */
  mapXsdTypeToOpenApi(xsdType) {
    if (!xsdType) return 'string';
    
    const typeMap = {
      'xs:string': 'string',
      'xs:int': 'integer',
      'xs:integer': 'integer', 
      'xs:long': 'integer',
      'xs:short': 'integer',
      'xs:byte': 'integer',
      'xs:decimal': 'number',
      'xs:float': 'number',
      'xs:double': 'number',
      'xs:boolean': 'boolean',
      'xs:date': 'string',
      'xs:dateTime': 'string',
      'xs:time': 'string',
      'xs:duration': 'string',
      'xs:base64Binary': 'string',
      'xs:hexBinary': 'string',
      'xs:anyURI': 'string'
    };
    
    // Remove namespace prefix if present
    const cleanType = xsdType.includes(':') ? xsdType.split(':')[1] : xsdType;
    
    return typeMap[xsdType] || typeMap[`xs:${cleanType}`] || 'string';
  }

  /**
   * Enhance OpenAPI paths with proper request/response bodies from WADL
   */
  async enhanceOpenApiPaths(openApiSpec, wadlObj) {
    this.log('Enhancing OpenAPI paths with WADL request/response definitions...', 'progress');
    
    if (!openApiSpec.paths || !wadlObj.application || !wadlObj.application.resources) {
      return;
    }
    
    // Extract WADL resources
    const resources = Array.isArray(wadlObj.application.resources) 
      ? wadlObj.application.resources 
      : [wadlObj.application.resources];
    
    resources.forEach(resource => {
      this.processWadlResource(resource, '', openApiSpec);
    });
  }
  
  /**
   * Process WADL resource recursively
   */
  processWadlResource(resource, basePath, openApiSpec) {
    if (!resource) return;
    
    const currentPath = basePath + (resource['@_path'] || '');
    
    // Process methods in this resource
    if (resource.method) {
      const methods = Array.isArray(resource.method) ? resource.method : [resource.method];
      methods.forEach(method => {
        this.processWadlMethod(method, currentPath, openApiSpec);
      });
    }
    
    // Process nested resources
    if (resource.resource) {
      const nestedResources = Array.isArray(resource.resource) ? resource.resource : [resource.resource];
      nestedResources.forEach(nestedResource => {
        this.processWadlResource(nestedResource, currentPath, openApiSpec);
      });
    }
  }
  
  /**
   * Process WADL method and enhance corresponding OpenAPI path
   */
  processWadlMethod(method, resourcePath, openApiSpec) {
    if (!method || !method['@_name']) return;
    
    const httpMethod = method['@_name'].toLowerCase();
    const methodId = method['@_id'];
    
    // Find corresponding OpenAPI path
    let openApiPath = null;
    let pathKey = null;
    
    for (const [path, pathObj] of Object.entries(openApiSpec.paths)) {
      if (pathObj[httpMethod] && pathObj[httpMethod].operationId === methodId) {
        openApiPath = pathObj[httpMethod];
        pathKey = path;
        break;
      }
    }
    
    if (!openApiPath) {
      this.log(`Could not find OpenAPI path for method ${methodId} at ${resourcePath}`, 'warn');
      return;
    }
    
    // Process request
    if (method.request && method.request.representation) {
      const representations = Array.isArray(method.request.representation) 
        ? method.request.representation 
        : [method.request.representation];
      
      representations.forEach(rep => {
        if (rep['@_element']) {
          const elementName = this.extractElementName(rep['@_element'], openApiSpec);
          const mediaType = rep['@_mediaType'] || 'application/json';
          
          if (!openApiPath.requestBody) {
            openApiPath.requestBody = {
              required: true,
              content: {}
            };
          }
          
          if (!openApiPath.requestBody.content[mediaType]) {
            openApiPath.requestBody.content[mediaType] = {
              schema: {
                $ref: `#/components/schemas/${elementName}`
              }
            };
          }
        }
      });
    }
    
    // Process response
    if (method.response && method.response.representation) {
      const representations = Array.isArray(method.response.representation) 
        ? method.response.representation 
        : [method.response.representation];
      
      representations.forEach(rep => {
        if (rep['@_element']) {
          const elementName = this.extractElementName(rep['@_element'], openApiSpec);
          const mediaType = rep['@_mediaType'] || 'application/json';
          
          if (!openApiPath.responses['200']) {
            openApiPath.responses['200'] = {
              description: 'Successful Response',
              content: {}
            };
          }
          
          if (!openApiPath.responses['200'].content) {
            openApiPath.responses['200'].content = {};
          }
          
          openApiPath.responses['200'].content[mediaType] = {
            schema: {
              $ref: `#/components/schemas/${elementName}`
            }
          };
        }
      });
    }
  }
  
  /**
   * Extract element name from namespaced element reference and resolve to actual schema name
   */
  extractElementName(elementRef, openApiSpec) {
    if (!elementRef) return null;
    
    // Handle namespaced elements like "rol:SIGetAssociatedTransactionListRequest"
    let baseName = elementRef.includes(':') ? elementRef.split(':')[1] : elementRef;
    
    // Check if the schema exists directly
    if (openApiSpec?.components?.schemas?.[baseName]) {
      return baseName;
    }
    
    // Try variations: ElementName -> ElementNameType, ElementNameElement
    const variations = [
      baseName,
      `${baseName}Type`,
      `${baseName}Element`
    ];
    
    for (const variation of variations) {
      if (openApiSpec?.components?.schemas?.[variation]) {
        return variation;
      }
    }
    
    // If no schema found, log warning and return original
    this.log(`Warning: Schema not found for element '${baseName}', tried variations: ${variations.join(', ')}`, 'warn');
    return baseName;
  }

  /**
   * Enhance Postman collection request bodies with better examples
   */
  enhancePostmanRequestBodies(collection, openApiSpec) {
    if (!collection.item || !openApiSpec.components?.schemas) return;
    
    collection.item.forEach(item => {
      if (item.request?.body?.raw) {
        // Handle cases where raw body is just "string" or not valid JSON FIRST
        if (item.request.body.raw === 'string' || item.request.body.raw === '{}') {
          // For endpoints that actually expect just a string (not JSON), provide a better placeholder
          item.request.body.raw = '"string"';  // JSON-encoded string
          return;
        }
        
        // Try to parse and enhance existing JSON bodies
        try {
          const requestBody = JSON.parse(item.request.body.raw);
          const enhancedBody = this.generateBetterRequestBody(requestBody, openApiSpec.components.schemas);
          item.request.body.raw = JSON.stringify(enhancedBody, null, 2);
        } catch (error) {
          // Keep original if parsing fails
          this.log(`Warning: Could not enhance request body for ${item.name}: ${error.message}`, 'warn');
        }
      }
    });
  }

  /**
   * Generate request body from OpenAPI schema for endpoints that don't have proper bodies
   */
  generateRequestBodyFromSchema(operationId, openApiSpec) {
    // Try to find the request schema in the paths
    for (const [path, pathObj] of Object.entries(openApiSpec.paths || {})) {
      for (const [method, methodObj] of Object.entries(pathObj)) {
        if (methodObj.operationId === operationId && methodObj.requestBody) {
          const schemaRef = methodObj.requestBody.content?.['application/json']?.schema?.$ref;
          if (schemaRef) {
            const schemaName = schemaRef.split('/').pop();
            const schema = openApiSpec.components?.schemas?.[schemaName];
            if (schema) {
              return this.generateRequestBodyFromOpenApiSchema(schema, openApiSpec.components.schemas);
            }
          }
        }
      }
    }
    return null;
  }

  /**
   * Generate request body from OpenAPI schema definition
   */
  generateRequestBodyFromOpenApiSchema(schema, allSchemas, visited = new Set()) {
    if (!schema || typeof schema !== 'object') return null;
    
    if (schema.type === 'object' && schema.properties) {
      const result = {};
      for (const [propName, propSchema] of Object.entries(schema.properties)) {
        if (propSchema.$ref) {
          const refSchemaName = propSchema.$ref.split('/').pop();
          if (!visited.has(refSchemaName) && allSchemas[refSchemaName]) {
            visited.add(refSchemaName);
            result[propName] = this.generateRequestBodyFromOpenApiSchema(allSchemas[refSchemaName], allSchemas, visited);
            visited.delete(refSchemaName);
          } else {
            result[propName] = 'object';
          }
        } else if (propSchema.type === 'object') {
          result[propName] = this.generateRequestBodyFromOpenApiSchema(propSchema, allSchemas, visited);
        } else if (propSchema.type === 'array') {
          result[propName] = [];
        } else if (propSchema.type === 'integer') {
          result[propName] = 'integer';
        } else if (propSchema.type === 'boolean') {
          result[propName] = 'boolean';
        } else if (propSchema.enum && propSchema.enum.length > 0) {
          result[propName] = propSchema.enum[0];
        } else {
          result[propName] = 'string';
        }
      }
      return result;
    }
    
    return null;
  }

  /**
   * Generate better request body with data type indicators
   */
  generateBetterRequestBody(obj, schemas, visited = new Set()) {
    if (typeof obj !== 'object' || obj === null) return obj;
    
    const enhanced = {};
    
    for (const [key, value] of Object.entries(obj)) {
      if (typeof value === 'object' && value !== null) {
        enhanced[key] = this.generateBetterRequestBody(value, schemas, visited);
      } else if (typeof value === 'number') {
        // Show data type for numbers
        enhanced[key] = "integer";
      } else if (typeof value === 'string') {
        // Check if this looks like an enum value (short, capitalized, or known values)
        if (this.isLikelyEnumValue(value)) {
          // Keep enum values as they are
          enhanced[key] = value;
        } else {
          // Replace all other strings with data type indicator
          enhanced[key] = "string";
        }
      } else if (typeof value === 'boolean') {
        enhanced[key] = "boolean";
      } else {
        enhanced[key] = value;
      }
    }
    
    return enhanced;
  }

  /**
   * Check if a string value is likely an enum value
   */
  isLikelyEnumValue(value) {
    // Common enum patterns
    const enumPatterns = [
      /^[A-Z]$/,                    // Single uppercase letter (like "I", "A")
      /^[A-Z][a-z]+$/,              // Capitalized word (like "Dispute", "PreArb")
      /^[A-Z_]+$/,                  // All caps with underscores
      /^(true|false)$/i,            // Boolean strings
      /^(yes|no)$/i,                // Yes/No values
    ];
    
    // Short values (likely enum values)
    if (value.length <= 10 && !value.includes('_value') && !value.includes(' ')) {
      return enumPatterns.some(pattern => pattern.test(value));
    }
    
    return false;
  }

  /**
   * Add form-data alternatives for each request in the collection
   */
  addFormDataAlternatives(collection) {
    if (!collection.item) return;
    
    const itemsToAdd = [];
    
    collection.item.forEach(item => {
      if (item.request?.body?.raw && item.request.body.mode === 'raw') {
        try {
          const jsonBody = JSON.parse(item.request.body.raw);
          const formDataBody = this.convertJsonToFormData(jsonBody);
          
          if (formDataBody && formDataBody.length > 0) {
            // Create a duplicate request with form-data
            const formDataItem = JSON.parse(JSON.stringify(item));
            formDataItem.id = this.generateId();
            formDataItem.name = `${item.name} (Form-Data)`;
            formDataItem.request.name = `${item.request.name} (Form-Data)`;
            
            // Update body to form-data
            formDataItem.request.body = {
              mode: 'formdata',
              formdata: formDataBody
            };
            
            // Update content-type header
            const headers = formDataItem.request.header || [];
            const contentTypeIndex = headers.findIndex(h => h.key.toLowerCase() === 'content-type');
            if (contentTypeIndex >= 0) {
              headers[contentTypeIndex].value = 'application/x-www-form-urlencoded';
            } else {
              headers.push({
                key: 'Content-Type',
                value: 'application/x-www-form-urlencoded'
              });
            }
            
            itemsToAdd.push(formDataItem);
          }
        } catch (error) {
          // Skip non-JSON bodies
        }
      }
    });
    
    // Add form-data alternatives to the collection
    collection.item.push(...itemsToAdd);
  }

  /**
   * Convert JSON object to Postman form-data format
   */
  convertJsonToFormData(obj, prefix = '') {
    const formData = [];
    
    for (const [key, value] of Object.entries(obj)) {
      const fieldName = prefix ? `${prefix}.${key}` : key;
      
      if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
        // Nested object - flatten it
        formData.push(...this.convertJsonToFormData(value, fieldName));
      } else if (Array.isArray(value)) {
        // Array - create multiple entries or JSON string
        value.forEach((item, index) => {
          if (typeof item === 'object' && item !== null) {
            formData.push(...this.convertJsonToFormData(item, `${fieldName}[${index}]`));
          } else {
            formData.push({
              key: `${fieldName}[${index}]`,
              value: String(item),
              type: 'text'
            });
          }
        });
      } else {
        // Simple value
        formData.push({
          key: fieldName,
          value: String(value),
          type: 'text'
        });
      }
    }
    
    return formData;
  }

  /**
   * Generate a simple UUID for Postman items
   */
  generateId() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  }

  /**
   * Enhanced conversion with schema integration
   */
  async convertWithSchemas(inputPath, outputPath, collectionName) {
    try {
      this.log('Starting enhanced WADL conversion with schema integration...', 'progress');
      
      // Parse WADL file
      const wadlData = await this.parseWadlFile(inputPath);
      const wadlDir = path.dirname(inputPath);
      
      // Extract schema references
      const schemaRefs = this.extractSchemaReferences(wadlData.parsed);
      
      // Parse XSD files if found
      const xsdSchemas = {};
      for (const ref of schemaRefs) {
        if (ref.type === 'xsdFile' || ref.location.endsWith('.xsd')) {
          const xsdData = await this.parseXsdFile(ref.location, wadlDir);
          if (xsdData) {
            const definitions = this.extractSchemaDefinitions(xsdData.parsed);
            const openApiSchemas = this.convertXsdToOpenApiSchema(definitions);
            Object.assign(xsdSchemas, openApiSchemas);
          }
        }
      }
      
      // Convert WADL to OpenAPI using existing method
      this.log('Converting WADL to OpenAPI...', 'progress');
      const openApiResult = await this.convertWadlToOpenApi(inputPath);
      
      // Enhance OpenAPI with extracted schemas
      if (Object.keys(xsdSchemas).length > 0) {
        this.log('Enhancing OpenAPI with XSD schemas...', 'schema');
        
        if (!openApiResult.spec.components) {
          openApiResult.spec.components = {};
        }
        if (!openApiResult.spec.components.schemas) {
          openApiResult.spec.components.schemas = {};
        }
        
        // Merge XSD schemas into OpenAPI
        Object.assign(openApiResult.spec.components.schemas, xsdSchemas);
        
        // Enhance OpenAPI paths with proper request/response bodies from WADL
        await this.enhanceOpenApiPaths(openApiResult.spec, wadlData.parsed);
        
        this.log(`Added ${Object.keys(xsdSchemas).length} schema definitions to OpenAPI spec`, 'success');
      }
      
      // Convert to Postman collection
      this.log('Converting enhanced OpenAPI to Postman collection...', 'progress');
      const postmanResult = await this.convertOpenApiToPostman(openApiResult, collectionName);
      
      // Enhance Postman collection with better request body examples
      this.enhancePostmanRequestBodies(postmanResult.collection, openApiResult.spec);
      
      // Add form-data alternatives for each request
      this.addFormDataAlternatives(postmanResult.collection);
      
      // Save the enhanced collection
      const resolvedOutputPath = path.resolve(outputPath);
      fs.writeFileSync(resolvedOutputPath, JSON.stringify(postmanResult.collection, null, 2));
      
      this.log(`Enhanced collection saved: ${resolvedOutputPath}`, 'success');
      
      // Also save the enhanced OpenAPI spec for inspection
      const openApiPath = resolvedOutputPath.replace('.json', '-openapi.json');
      fs.writeFileSync(openApiPath, JSON.stringify(openApiResult.spec, null, 2));
      this.log(`Enhanced OpenAPI spec saved: ${openApiPath}`, 'success');
      
      return {
        postmanCollection: resolvedOutputPath,
        openApiSpec: openApiPath,
        schemasFound: Object.keys(xsdSchemas).length,
        schemaReferences: schemaRefs.length
      };
      
    } catch (error) {
      this.log(`Enhanced conversion failed: ${error.message}`, 'error');
      throw error;
    }
  }

  /**
   * Fallback to original WADL to OpenAPI conversion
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
   * Convert OpenAPI to Postman collection
   */
  async convertOpenApiToPostman(openApiSpec, collectionName) {
    return new Promise((resolve, reject) => {
      const timeoutId = setTimeout(() => {
        reject(new Error(`OpenAPI to Postman conversion timed out after ${this.options.timeout}ms`));
      }, this.options.timeout);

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

        if (!result.result || !result.output || !result.output[0] || !result.output[0].data) {
          reject(new Error('Invalid Postman collection result'));
          return;
        }

        resolve({
          collection: result.output[0].data,
          info: result.result
        });
      });
    });
  }
}

// Export for use
module.exports = EnhancedWadlConverter;

// CLI execution
if (require.main === module) {
  const args = process.argv.slice(2);
  
  if (args.length === 0) {
    console.log('Enhanced WADL to Postman Converter');
    console.log('');
    console.log('Usage:');
    console.log('  node enhanced-wadl-converter.js <input.wadl> [options]');
    console.log('');
    console.log('Options:');
    console.log('  --output <file>     Output file path (default: enhanced-collection.json)');
    console.log('  --name <name>       Collection name (default: Enhanced WADL Collection)');
    console.log('  --format <format>   Output format: postman, openapi, json (default: postman)');
    console.log('  --help              Show this help message');
    console.log('');
    console.log('Examples:');
    console.log('  node enhanced-wadl-converter.js service.wadl');
    console.log('  node enhanced-wadl-converter.js service.wadl --output my-collection.json');
    console.log('  node enhanced-wadl-converter.js service.wadl --format openapi --output api-spec.json');
    process.exit(0);
  }
  
  const inputWadl = args[0];
  let outputFile = 'enhanced-collection.json';
  let collectionName = 'Enhanced WADL Collection';
  let format = 'postman';
  
  // Parse command line arguments
  for (let i = 1; i < args.length; i += 2) {
    switch (args[i]) {
      case '--output':
        outputFile = args[i + 1];
        break;
      case '--name':
        collectionName = args[i + 1];
        break;
      case '--format':
        format = args[i + 1];
        break;
      case '--help':
        // Help already shown above
        process.exit(0);
        break;
    }
  }
  
  if (!inputWadl) {
    console.error('❌ Error: Input WADL file is required');
    process.exit(1);
  }
  
  if (!fs.existsSync(inputWadl)) {
    console.error(`❌ Error: Input file "${inputWadl}" not found`);
    process.exit(1);
  }
  
  const converter = new EnhancedWadlConverter({ verbose: true });
  
  converter.convertWithSchemas(inputWadl, outputFile, collectionName)
    .then(result => {
      console.log('🎉 Enhanced conversion completed successfully!');
      console.log(`📋 Schemas found: ${result.schemasFound}`);
      console.log(`🔗 Schema references: ${result.schemaReferences}`);
      console.log(`📄 Postman collection: ${result.postmanCollection}`);
      console.log(`📋 OpenAPI spec: ${result.openApiSpec}`);
    })
    .catch(error => {
      console.error('❌ Enhanced conversion failed:', error.message);
      console.error('💡 Try using the basic converter: node wadl-to-postman-converter.js');
      process.exit(1);
    });
}
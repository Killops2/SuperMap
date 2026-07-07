/**
 * Geometry Engine Module
 * 
 * A pure logic layer for advanced geometry operations in SuperMap.
 * This module provides:
 * - Spline-based arrows with smooth curves
 * - Zone objects with boolean operations
 * - Derived front lines from zones
 * - Nuclear blast radius calculations
 * - Dependency tracking for automatic updates
 * 
 * Design Principles:
 * 1. UI never directly manipulates geometry
 * 2. All operations are GeoJSON-in, GeoJSON-out
 * 3. Side-effect free (doesn't modify inputs)
 * 4. Backward compatible with existing DrawingFeature system
 */

// Main engine
export { GeometryEngine, geometryEngine } from './GeometryEngine';

// Geometry objects
export { ArrowObject } from './objects/ArrowObject';
export { ZoneObject } from './objects/ZoneObject';
export { FrontLineObject } from './objects/FrontLineObject';
export { NuclearBlastObject } from './objects/NuclearBlastObject';
export { BaseGeometryObject, isGeometryObject } from './objects/BaseGeometryObject';

// Dependency tracking
export { DependencyGraph, dependencyGraph } from './dependency/DependencyGraph';

// Algorithms
export * from './algorithms/splines';
export * from './algorithms/tangent';
export * from './algorithms/boolean';
export * from './algorithms/offsets';

// Types
export * from './types';
